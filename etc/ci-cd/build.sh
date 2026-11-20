#!/bin/bash

# Change to project directory if argument provided
if [ "$1" ]; then
    cd $1 || exit
fi

# Check required environment variables
if [ -z "$REPOSITORY_PATH" ]; then
    echo "Error: REPOSITORY_PATH environment variable is required"
    exit 1
fi

if [ -z "$BUILD_ENV" ]; then
    echo "Error: BUILD_ENV environment variable is required"
    exit 1
fi

if [ -z "$CI_COMMIT_SHORT_SHA" ]; then
    echo "Error: CI_COMMIT_SHORT_SHA environment variable is required"
    exit 1
fi

# Define image names
COMMIT_IMAGE="${REPOSITORY_PATH}:${CI_COMMIT_SHORT_SHA}"
LATEST_IMAGE="${REPOSITORY_PATH}:latest"

echo "Building Docker images for ${BUILD_ENV} environment"
echo "Commit-specific image: ${COMMIT_IMAGE}"
echo "Latest image: ${LATEST_IMAGE}"

# Build the image with commit hash tag
echo "Building image with commit hash..."
docker build . -t "$COMMIT_IMAGE"

if [ $? -ne 0 ]; then
    echo "Error: Failed to build Docker image"
    exit 1
fi

# Create additional tag with latest for the same environment
echo "Tagging image as latest..."
docker tag "$COMMIT_IMAGE" "$LATEST_IMAGE"

if [ $? -ne 0 ]; then
    echo "Error: Failed to tag image as latest"
    exit 1
fi

# Push both images to registry
echo "Pushing commit-specific image: ${COMMIT_IMAGE}"
docker push "$COMMIT_IMAGE"

if [ $? -ne 0 ]; then
    echo "Error: Failed to push commit-specific image"
    exit 1
fi

echo "Pushing latest image: ${LATEST_IMAGE}"
docker push "$LATEST_IMAGE"

if [ $? -ne 0 ]; then
    echo "Error: Failed to push latest image"
    exit 1
fi

echo "Build and push completed successfully!"
echo "Images created:"
echo "  - ${COMMIT_IMAGE}"
echo "  - ${LATEST_IMAGE}"
