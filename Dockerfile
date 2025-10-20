# =============================================================================
# Multi-Stage Production Dockerfile for Research Squad
# =============================================================================
#
# This Dockerfile builds a production-ready container for the Research Squad
# multi-agent system using Bun runtime and Effect-TS.
#
# Build stages:
# 1. base      - Base Bun image with common setup
# 2. deps      - Install production dependencies
# 3. build     - Generate BAML client and compile TypeScript
# 4. production - Minimal runtime image
#
# Build command:
#   docker build -t research-squad:latest .
#
# Run command:
#   docker run -p 3000:3000 --env-file .env research-squad:latest
#
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Base Image
# -----------------------------------------------------------------------------
FROM oven/bun:1.1-slim AS base

# Set working directory
WORKDIR /app

# Install system dependencies for BAML and general runtime
RUN apt-get update && apt-get install -y \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Set production environment
ENV NODE_ENV=production

# -----------------------------------------------------------------------------
# Stage 2: Dependencies
# -----------------------------------------------------------------------------
FROM base AS deps

# Copy dependency manifests
COPY package.json bun.lock ./

# Install dependencies (production only)
RUN bun install --frozen-lockfile --production

# Install dev dependencies temporarily for build stage
RUN bun install --frozen-lockfile

# -----------------------------------------------------------------------------
# Stage 3: Build
# -----------------------------------------------------------------------------
FROM base AS build

# Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy source code
COPY . .

# Generate BAML client
RUN bun run baml:generate

# Type check
RUN bun run typecheck

# Build TypeScript to JavaScript
RUN bun run build

# Clean up dev dependencies
RUN rm -rf node_modules && bun install --frozen-lockfile --production

# -----------------------------------------------------------------------------
# Stage 4: Production Runtime
# -----------------------------------------------------------------------------
FROM oven/bun:1.1-slim AS production

WORKDIR /app

# Install runtime system dependencies only
RUN apt-get update && apt-get install -y \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user for security
RUN groupadd -r research && useradd -r -g research research

# Copy production dependencies
COPY --from=build --chown=research:research /app/node_modules ./node_modules

# Copy built application
COPY --from=build --chown=research:research /app/dist ./dist

# Copy BAML generated client
COPY --from=build --chown=research:research /app/baml_client ./baml_client

# Copy BAML source (needed for runtime)
COPY --from=build --chown=research:research /app/baml_src ./baml_src

# Copy package.json for metadata
COPY --from=build --chown=research:research /app/package.json ./

# Copy entry point
COPY --from=build --chown=research:research /app/src/main.ts ./src/main.ts

# Set ownership
RUN chown -R research:research /app

# Switch to non-root user
USER research

# Environment variables with defaults
ENV NODE_ENV=production
ENV PORT=3000
ENV LOG_LEVEL=info

# Expose application port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000/health || exit 1

# Default command runs the CLI help
CMD ["bun", "run", "src/main.ts", "--help"]

# =============================================================================
# Usage Examples:
# =============================================================================
#
# Build:
#   docker build -t research-squad:latest .
#
# Run query command:
#   docker run --rm \
#     --env-file .env \
#     research-squad:latest \
#     bun run src/main.ts query "What is Effect-TS?" --verbose
#
# Run with mounted volume for session persistence:
#   docker run --rm \
#     --env-file .env \
#     -v $(pwd)/data:/app/data \
#     research-squad:latest \
#     bun run src/main.ts query "Research topic"
#
# List sessions:
#   docker run --rm \
#     --env-file .env \
#     research-squad:latest \
#     bun run src/main.ts list-sessions --all
#
# Validate BAML:
#   docker run --rm \
#     --env-file .env \
#     research-squad:latest \
#     bun run src/main.ts validate-baml
#
# =============================================================================
