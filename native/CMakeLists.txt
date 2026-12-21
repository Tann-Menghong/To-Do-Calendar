cmake_minimum_required(VERSION 3.22)
project(todoai C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT LLAMA_SRC)
  message(FATAL_ERROR "Pass -DLLAMA_SRC=<path to llama.cpp>")
endif()
add_subdirectory(${LLAMA_SRC} build-llama)

add_library(todoai SHARED todoai.cpp)
target_link_libraries(todoai llama ggml android log)
target_link_options(todoai PRIVATE "-Wl,-z,max-page-size=16384")
