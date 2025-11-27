#!/bin/bash
# Azure App Service startup script for Linux

# Install frontend dependencies and build if not already done
if [ ! -d "frontend/dist" ]; then
  echo "Building frontend..."
  cd frontend
  npm install
  npm run build
  cd ..
fi

# Start the Node.js application
node server.js

