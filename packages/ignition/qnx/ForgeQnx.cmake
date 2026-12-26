# Include from the Marathon QNX application's CMake project (3.22+).
function(forge_link_qnx app nitro_target archive)
  if(NOT CMAKE_SYSTEM_NAME STREQUAL "QNX")
    message(FATAL_ERROR "Forge QNX requires a QNX toolchain")
  endif()
  if(NOT TARGET "${app}" OR NOT TARGET "${nitro_target}")
    message(FATAL_ERROR "Supply existing Marathon app and Nitro v1 targets")
  endif()
  if(NOT IS_ABSOLUTE "${archive}" OR NOT EXISTS "${archive}")
    message(FATAL_ERROR "Pass the absolute libnf_sys.a path from build.sh")
  endif()
  set(root "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/..")
  set(gen "${root}/nitrogen/generated")
  set(shared "${gen}/shared/c++")
  # These generated class descriptors are plain C++. Exclude JNI_OnLoad,
  # fbjni, ReactAndroid and the Android platform build flags.
  set(classes "${gen}/android/c++")
  target_sources(${app} PRIVATE
    "${root}/cpp/ForgeRustSession.cpp"
    "${root}/cpp/HybridForgeFactory.cpp"
    "${root}/cpp/HybridForgeDocument.cpp"
    "${gen}/android/NitroForgeV1OnLoad.cpp"
    "${shared}/ForgeBinaryCommandResult.cpp"
    "${shared}/ForgeCommand.cpp"
    "${shared}/ForgeCommandResult.cpp"
    "${shared}/ForgeEvent.cpp")
  foreach(kind IN ITEMS Document Factory MediaCache Task)
    target_sources(${app} PRIVATE
      "${shared}/HybridForge${kind}Spec.cpp"
      "${classes}/HybridForge${kind}SpecClass.cpp")
  endforeach()
  target_compile_features(${app} PRIVATE cxx_std_20)
  target_include_directories(${app} PRIVATE "${root}/cpp"
    "${shared}/include" "${classes}/include" "${gen}/android/include")
  target_link_libraries(${app} PRIVATE ${nitro_target} "${archive}")
endfunction()
