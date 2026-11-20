#!/bin/bash

if [ -n "$1" ]; then
  cd "$1" || exit
fi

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
  read -sr -p "ENTER THE SECRET PHRASE: " BUILD_KEY
  echo ""
fi

if [ -z "$BUILD_KEY" ]; then echo "BUILD_KEY empty"; exit 1; fi;
echo "BUILD_KEY READY"

SOURCE_FILE="./etc/secrets.${SERVER_NAME}.${BUILD_ENV}.tar.gz.ssl"
TARGET_DIR="./etc/secrets/${SERVER_NAME}-${BUILD_ENV}"

if [ ! -f "$SOURCE_FILE" ]; then
  echo "❌ Source secrets file not found: $SOURCE_FILE"
  exit 1
fi

echo "🔓 Decrypting secrets..."
echo "  ▸ Source: $SOURCE_FILE"
echo "  ▸ Target: $TARGET_DIR/"

rm -rf "$TARGET_DIR"
mkdir -p "$TARGET_DIR"
BUILD_KEY="$BUILD_KEY" openssl enc -d -aes-256-cbc -pbkdf2 -in "$SOURCE_FILE" -pass env:BUILD_KEY \
  | tar -xz -C "$TARGET_DIR"

if ! compgen -G "$TARGET_DIR/secrets.*.yaml" > /dev/null 2>&1; then
  echo "❌ No secrets.*.yaml files found in: $TARGET_DIR/"
  echo "🔎 Verify the BUILD_KEY is correct and the source file is valid: $SOURCE_FILE"
  exit 1
fi

echo ""
echo "✅ Secrets decrypted successfully"
