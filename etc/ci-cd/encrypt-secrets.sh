#!/bin/bash

if [ -n "$1" ]; then
  cd "$1" || exit
fi

#load env variables
if test -f .env; then
    set -o allexport
    source .env
    set +o allexport
    echo "ENVIRONMENT VARIABLES LOADED"
fi

if [ -z "$BUILD_ENV" ]; then
  read -rp "SPECIFY THE BUILD ENVIRONMENT: " BUILD_ENV
fi
if [ -z "$BUILD_ENV" ]; then echo "BUILD_ENV empty"; exit 1; fi;
echo "BUILD_ENV READY"

if [ -z "$SERVER_NAME" ]; then
  read -rp "SPECIFY THE SERVER NAME (e.g. staging): " SERVER_NAME
fi
if [ -z "$SERVER_NAME" ]; then echo "SERVER_NAME empty"; exit 1; fi;
echo "SERVER_NAME READY"

if [ -z "$BUILD_KEY" ]; then
  read -sr -p "ENTER A SECRET PHRASE: " BUILD_KEY
  echo ""
fi
if [ -z "$BUILD_KEY" ]; then echo "BUILD_KEY empty"; exit 1; fi;
echo "BUILD_KEY READY"

SOURCE_DIR="./etc/secrets/${SERVER_NAME}-${BUILD_ENV}"
TARGET_FILE="./etc/secrets.${SERVER_NAME}.${BUILD_ENV}.tar.gz.ssl"

if [ ! -d "$SOURCE_DIR" ]; then
  echo "❌ Source secrets folder not found: $SOURCE_DIR/"
  exit 1
fi

echo "🔒 Encrypting secrets..."
echo "  ▸ Source: $SOURCE_DIR/"
echo "  ▸ Target: $TARGET_FILE"

tar -cz -C "$SOURCE_DIR" . \
  | BUILD_KEY="$BUILD_KEY" openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BUILD_KEY -out "$TARGET_FILE"

echo ""
echo "✅ Secrets encrypted successfully"
echo "  ▸ Output: $TARGET_FILE"
