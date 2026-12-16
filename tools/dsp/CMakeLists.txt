cmake_minimum_required(VERSION 3.19)
project(InmarTrackerDSP LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 20)
# Build only the decoder libraries from the pinned InmarScope source.
set(JDSP ${INMARSCOPE}/third_party/jaero_dsp)
file(GLOB LIBCORRECT_SOURCES
    ${JDSP}/libcorrect/src/convolutional/*.c
    ${JDSP}/libcorrect/src/reed-solomon/*.c
    ${JDSP}/libcorrect/src/fec_shim.c)

add_library(jaero_dsp STATIC
    ${JDSP}/DSP.cpp
    ${JDSP}/mskdemodulator.cpp
    ${JDSP}/oqpskdemodulator.cpp
    ${JDSP}/burstmskdemodulator.cpp
    ${JDSP}/burstoqpskdemodulator.cpp
    ${JDSP}/coarsefreqestimate.cpp
    ${JDSP}/fftwrapper.cpp
    ${JDSP}/fftrwrapper.cpp
    ${JDSP}/jfft.cpp
    ${JDSP}/jconvolutionalcodec.cpp
    ${JDSP}/aerol.cpp
    ${JDSP}/jaero_demod.cpp
    ${LIBCORRECT_SOURCES}
)
target_include_directories(jaero_dsp PUBLIC
    ${JDSP}
    ${JDSP}/libcorrect/include
)
target_compile_definitions(jaero_dsp PUBLIC _USE_MATH_DEFINES)

# ---------------------------------------------------------------------------
# mbelib (AMBE/IMBE voice codec, C) for Aero C-channel voice decoding.
# ---------------------------------------------------------------------------
option(ENABLE_VOICE "Build optional voice codec" OFF)
if(ENABLE_VOICE)
  file(GLOB MBELIB_SOURCES ${INMARSCOPE}/third_party/mbelib/*.c)
  add_library(mbelib STATIC ${MBELIB_SOURCES})
  target_include_directories(mbelib PUBLIC ${INMARSCOPE}/third_party/mbelib)

endif()
