// On-phone AI for To-do Calendar: a small JNI wrapper around llama.cpp.
// One model and one context at a time; generation streams UTF-8 bytes back to Java.
#include <jni.h>
#include <android/log.h>
#include <atomic>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>
#include "llama.h"
#include "ggml-backend.h"

#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, "todoai", __VA_ARGS__)

static llama_model     * g_model   = nullptr;
static llama_context   * g_ctx     = nullptr;
static llama_batch_ext * g_batch   = nullptr;
static bool              g_inited  = false;
static int               g_nbatch  = 512;
static std::atomic<bool> g_stop{false};
static std::mutex        g_mu;

static void free_all() {
    if (g_batch) { llama_batch_ext_free(g_batch); g_batch = nullptr; }
    if (g_ctx)   { llama_free(g_ctx);             g_ctx   = nullptr; }
    if (g_model) { llama_model_free(g_model);     g_model = nullptr; }
}

static std::string jstr(JNIEnv * env, jstring s) {
    if (!s) return "";
    const char * c = env->GetStringUTFChars(s, nullptr);
    std::string out(c ? c : "");
    if (c) env->ReleaseStringUTFChars(s, c);
    return out;
}

// Java strings arrive as modified UTF-8, which differs from UTF-8 only for NUL and characters
// beyond the BMP; take the UTF-16 chars and encode them properly instead.
static std::string jutf8(JNIEnv * env, jstring s) {
    if (!s) return "";
    const jsize n = env->GetStringLength(s);
    const jchar * c = env->GetStringChars(s, nullptr);
    std::string out;
    out.reserve(n * 3);
    for (jsize i = 0; i < n; i++) {
        uint32_t cp = c[i];
        if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < n && c[i + 1] >= 0xDC00 && c[i + 1] <= 0xDFFF) {
            cp = 0x10000 + ((cp - 0xD800) << 10) + (c[i + 1] - 0xDC00);
            i++;
        }
        if (cp < 0x80) out += (char) cp;
        else if (cp < 0x800) { out += (char) (0xC0 | (cp >> 6)); out += (char) (0x80 | (cp & 0x3F)); }
        else if (cp < 0x10000) { out += (char) (0xE0 | (cp >> 12)); out += (char) (0x80 | ((cp >> 6) & 0x3F)); out += (char) (0x80 | (cp & 0x3F)); }
        else { out += (char) (0xF0 | (cp >> 18)); out += (char) (0x80 | ((cp >> 12) & 0x3F)); out += (char) (0x80 | ((cp >> 6) & 0x3F)); out += (char) (0x80 | (cp & 0x3F)); }
    }
    env->ReleaseStringChars(s, c);
    return out;
}

// Length of the longest prefix of buf that ends on a whole UTF-8 character.
static size_t utf8_complete(const std::string & buf) {
    size_t n = buf.size();
    for (size_t back = 1; back <= 4 && back <= n; back++) {
        unsigned char c = (unsigned char) buf[n - back];
        if ((c & 0xC0) == 0x80) continue;                       // continuation byte
        size_t need = (c & 0x80) == 0 ? 1 : (c & 0xE0) == 0xC0 ? 2 : (c & 0xF0) == 0xE0 ? 3 : (c & 0xF8) == 0xF0 ? 4 : 1;
        return back >= need ? n : n - back;
    }
    return n;
}

static void set_tokens(const llama_token * tok, int n, llama_pos pos0, bool logits_last) {
    llama_batch_ext_clear(g_batch);
    for (int i = 0; i < n; i++) {
        const int32_t idx = llama_batch_ext_add_token(g_batch, 0, tok[i]);
        const llama_pos p = pos0 + i;
        llama_batch_ext_set_pos(g_batch, idx, &p);
    }
    if (logits_last) llama_batch_ext_set_output_logits(g_batch, n - 1, true);
}

extern "C" JNIEXPORT jboolean JNICALL
Java_app_todocalendar_Llama_nativeLoad(JNIEnv * env, jclass, jstring jlib, jstring jpath, jint nctx, jint nthreads) {
    std::lock_guard<std::mutex> lk(g_mu);
    if (!g_inited) {
        llama_log_set([](enum ggml_log_level level, const char * text, void *) {
            if (level >= GGML_LOG_LEVEL_ERROR) LOGE("%s", text);
        }, nullptr);
        ggml_backend_load_all_from_path(jstr(env, jlib).c_str());
        llama_backend_init();
        g_inited = true;
    }
    free_all();
    llama_model_params mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    g_model = llama_model_load_from_file(jstr(env, jpath).c_str(), mp);
    if (!g_model) { LOGE("model load failed"); return JNI_FALSE; }
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = nctx;
    cp.n_batch = g_nbatch;
    cp.n_ubatch = g_nbatch;
    cp.n_threads = nthreads;
    cp.n_threads_batch = nthreads;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) { LOGE("context init failed"); free_all(); return JNI_FALSE; }
    g_batch = llama_batch_ext_init(g_ctx);
    if (!g_batch) { free_all(); return JNI_FALSE; }
    return JNI_TRUE;
}

extern "C" JNIEXPORT void JNICALL
Java_app_todocalendar_Llama_nativeFree(JNIEnv *, jclass) {
    g_stop = true;
    std::lock_guard<std::mutex> lk(g_mu);
    free_all();
}

extern "C" JNIEXPORT void JNICALL
Java_app_todocalendar_Llama_nativeStop(JNIEnv *, jclass) { g_stop = true; }

// Returns null when it finished, or an error message.
extern "C" JNIEXPORT jstring JNICALL
Java_app_todocalendar_Llama_nativeGenerate(JNIEnv * env, jclass, jstring jsys, jstring juser, jstring jgrammar,
                                           jint max_tokens, jfloat temp, jobject sink) {
    std::lock_guard<std::mutex> lk(g_mu);
    if (!g_ctx) return env->NewStringUTF("model not loaded");
    g_stop = false;

    jclass cls = env->GetObjectClass(sink);
    jmethodID on_token = env->GetMethodID(cls, "onToken", "([B)Z");
    if (!on_token) return env->NewStringUTF("bad callback");

    const llama_vocab * vocab = llama_model_get_vocab(g_model);
    const std::string sys = jutf8(env, jsys), user = jutf8(env, juser), grammar = jutf8(env, jgrammar);

    // chat template from the model file
    std::vector<llama_chat_message> msgs;
    if (!sys.empty()) msgs.push_back({"system", sys.c_str()});
    msgs.push_back({"user", user.c_str()});
    const char * tmpl = llama_model_chat_template(g_model, nullptr);
    std::vector<char> buf(sys.size() + user.size() + 1024);
    int len = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, buf.data(), (int32_t) buf.size());
    if (len > (int) buf.size()) {
        buf.resize(len + 1);
        len = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, buf.data(), (int32_t) buf.size());
    }
    std::string prompt = len > 0 ? std::string(buf.data(), len)
                                 : (sys.empty() ? "" : sys + "\n\n") + user + "\n";
    // Qwen 3.x models think aloud first unless the reply opens with an empty think block: on a phone
    // that only costs time, so skip it.
    if (tmpl && strstr(tmpl, "<think>")) prompt += "<think>\n\n</think>\n\n";

    int n = -llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), nullptr, 0, true, true);
    std::vector<llama_token> toks(n > 0 ? n : 0);
    if (n <= 0 || llama_tokenize(vocab, prompt.c_str(), (int32_t) prompt.size(), toks.data(), n, true, true) < 0)
        return env->NewStringUTF("could not read the prompt");
    const int n_ctx = (int) llama_n_ctx(g_ctx);
    if (n + max_tokens + 4 > n_ctx) {
        if (n + 64 > n_ctx) return env->NewStringUTF("request too long for the phone model");
        max_tokens = n_ctx - n - 4;
    }

    llama_memory_clear(llama_get_memory(g_ctx), true);

    for (int i = 0; i < n; i += g_nbatch) {
        const int m = std::min(g_nbatch, n - i);
        set_tokens(toks.data() + i, m, i, i + m == n);
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, g_batch) != 0) return env->NewStringUTF("decode failed");
        if (g_stop) return nullptr;
    }

    llama_sampler * smpl = llama_sampler_chain_init(llama_sampler_chain_default_params());
    if (!grammar.empty()) {
        llama_sampler * g = llama_sampler_init_grammar(vocab, grammar.c_str(), "root");
        if (!g) { llama_sampler_free(smpl); return env->NewStringUTF("bad grammar"); }
        llama_sampler_chain_add(smpl, g);
    }
    llama_sampler_chain_add(smpl, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_p(0.9f, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_temp(temp));
    llama_sampler_chain_add(smpl, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    std::string pending;
    llama_pos pos = n;
    const char * err = nullptr;
    for (int i = 0; i < max_tokens && !g_stop; i++) {
        llama_token t = llama_sampler_sample(smpl, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, t)) break;
        char piece[256];
        int pn = llama_token_to_piece(vocab, t, piece, sizeof(piece), 0, false);
        if (pn > 0) {
            pending.append(piece, pn);
            size_t ok = utf8_complete(pending);
            if (ok > 0) {
                jbyteArray arr = env->NewByteArray((jsize) ok);
                env->SetByteArrayRegion(arr, 0, (jsize) ok, (const jbyte *) pending.data());
                jboolean go = env->CallBooleanMethod(sink, on_token, arr);
                env->DeleteLocalRef(arr);
                pending.erase(0, ok);
                if (env->ExceptionCheck()) { env->ExceptionClear(); err = "callback failed"; break; }
                if (!go) break;
            }
        }
        set_tokens(&t, 1, pos++, true);
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, g_batch) != 0) { err = "decode failed"; break; }
    }
    llama_sampler_free(smpl);
    return err ? env->NewStringUTF(err) : nullptr;
}
