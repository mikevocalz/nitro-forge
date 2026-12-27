cmake_minimum_required(VERSION 3.22.1)
project(NitroForgePersona LANGUAGES C CXX)

add_library(NitroForgePersona SHARED src/main/cpp/OnLoad.cpp ../cpp/PersonaCore.cpp)
target_include_directories(NitroForgePersona PRIVATE ../cpp)
include("${CMAKE_CURRENT_SOURCE_DIR}/../nitrogen/generated/android/NitroForgePersona+autolinking.cmake")
