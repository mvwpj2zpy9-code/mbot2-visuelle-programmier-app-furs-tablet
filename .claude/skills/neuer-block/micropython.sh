#!/bin/bash
# Baut MicroPython 1.11, die Fassung auf dem Roboter, im angegebenen Ordner und gibt den Pfad
# zum Programm aus. Braucht einen C-Compiler und Zugang zu GitHub, dauert meist unter einer Minute.
set -euo pipefail
ordner=${1:?Aufruf: micropython.sh ORDNER}
mkdir -p "$ordner"
cd "$ordner"
quelle=$PWD/micropython-1.11
if [ ! -x "$quelle/ports/unix/micropython" ]; then
  curl -sSfL https://codeload.github.com/micropython/micropython/tar.gz/refs/tags/v1.11 | tar xz
  # Neue Compiler warnen vor altem Code, das soll nicht abbrechen.
  sed -i 's/ -Werror//' "$quelle/mpy-cross/Makefile" "$quelle/ports/unix/Makefile"
  { make -C "$quelle/mpy-cross" -j4
    make -C "$quelle/ports/unix" -j4 MICROPY_PY_BTREE=0 MICROPY_PY_FFI=0 MICROPY_PY_USSL=0 MICROPY_SSL_AXTLS=0 MICROPY_PY_JNI=0
  } > bau.txt 2>&1 || { tail -20 bau.txt >&2; exit 1; }
fi
echo "$quelle/ports/unix/micropython"
