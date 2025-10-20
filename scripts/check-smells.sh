#!/bin/bash

# ==============================================================================
# Effect Migration Code Smell Detector
# ==============================================================================
#
# This script detects anti-patterns and code smells that violate Effect
# best practices. It should be run as part of CI/CD and before commits.
#
# Usage:
#   bash scripts/check-smells.sh
#   bun run check-smells
#
# Exit codes:
#   0 - All checks passed
#   1 - Code smells detected
# ==============================================================================

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Counters
ERRORS=0
WARNINGS=0

echo -e "${BLUE}===================================${NC}"
echo -e "${BLUE}Effect Code Smell Detector${NC}"
echo -e "${BLUE}===================================${NC}\n"

# ==============================================================================
# Check 1: No try/catch in business logic
# ==============================================================================
echo -e "${BLUE}[1/7] Checking for try/catch blocks in business logic...${NC}"

# Allow try/catch only in specific safe locations
ALLOWED_TRY_CATCH_LOCATIONS=(
  "src/cli/validate.ts"           # Legacy validation CLI can keep try/catch
  "test.ts"                        # Tests can use try/catch
  "spec.ts"                        # Tests can use try/catch
)

# Build exclusion pattern for grep
EXCLUDE_PATTERN=""
for location in "${ALLOWED_TRY_CATCH_LOCATIONS[@]}"; do
  EXCLUDE_PATTERN="${EXCLUDE_PATTERN} --exclude='*${location}'"
done

# Search for try/catch blocks
TRY_CATCH_RESULTS=$(eval "rg 'try \{' src/ --type ts -n ${EXCLUDE_PATTERN}" 2>/dev/null || true)

if [ -n "$TRY_CATCH_RESULTS" ]; then
  echo -e "${RED}❌ Found try/catch blocks in business logic:${NC}"
  echo "$TRY_CATCH_RESULTS"
  echo -e "\n${YELLOW}💡 Use Effect.tryPromise, Effect.try, or Effect.catchTag instead${NC}\n"
  ((ERRORS++))
else
  echo -e "${GREEN}✅ No try/catch blocks found in business logic${NC}\n"
fi

# ==============================================================================
# Check 2: No console.log except in CLI
# ==============================================================================
echo -e "${BLUE}[2/7] Checking for console statements outside CLI...${NC}"

# Allow console statements only in CLI and tests
CONSOLE_RESULTS=$(rg "console\.(log|error|warn|info|debug)" src/ --type ts -n \
  --glob '!src/cli/**' \
  --glob '!**/*.test.ts' \
  --glob '!**/*.spec.ts' \
  2>/dev/null || true)

if [ -n "$CONSOLE_RESULTS" ]; then
  echo -e "${YELLOW}⚠️  Found console statements outside CLI:${NC}"
  echo "$CONSOLE_RESULTS"
  echo -e "\n${YELLOW}💡 Use Effect.log* methods for structured logging${NC}\n"
  ((WARNINGS++))
else
  echo -e "${GREEN}✅ No console statements found outside CLI${NC}\n"
fi

# ==============================================================================
# Check 3: No async/await except in Effect.tryPromise wrappers
# ==============================================================================
echo -e "${BLUE}[3/7] Checking for async/await outside Effect wrappers...${NC}"

# Find async functions that aren't in tryPromise context
# Note: async functions inside Effect.tryPromise (try: async () => {}) are legitimate
# We only flag async functions that are NOT preceded by "try:" which indicates Effect.tryPromise
ASYNC_RESULTS=$(rg "async (function|\()" src/services/ src/domain/ src/infrastructure/ --type ts -n 2>/dev/null || true)

if [ -n "$ASYNC_RESULTS" ]; then
  # Filter out legitimate uses (inside tryPromise via "try: async", or in test setup)
  SUSPICIOUS_ASYNC=$(echo "$ASYNC_RESULTS" | grep -v "try: async" | grep -v "test" | grep -v "Effect.tryPromise" || true)

  if [ -n "$SUSPICIOUS_ASYNC" ]; then
    echo -e "${YELLOW}⚠️  Found async functions outside Effect wrappers:${NC}"
    echo "$SUSPICIOUS_ASYNC"
    echo -e "\n${YELLOW}💡 Use Effect.gen instead of async/await${NC}\n"
    ((WARNINGS++))
  else
    echo -e "${GREEN}✅ All async functions are properly wrapped${NC}\n"
  fi
else
  echo -e "${GREEN}✅ No suspicious async functions found${NC}\n"
fi

# ==============================================================================
# Check 4: No Effect.run* inside services
# ==============================================================================
echo -e "${BLUE}[4/7] Checking for Effect.run* inside services...${NC}"

# Effect.run* should only appear in main.ts and test files
RUN_RESULTS=$(rg "Effect\.run(Promise|Sync|Callback|Fork)" src/services/ src/domain/ src/infrastructure/ --type ts -n 2>/dev/null || true)

if [ -n "$RUN_RESULTS" ]; then
  echo -e "${RED}❌ Found Effect.run* inside services:${NC}"
  echo "$RUN_RESULTS"
  echo -e "\n${YELLOW}💡 Effect.run* should only be called at application edges (main.ts)${NC}\n"
  ((ERRORS++))
else
  echo -e "${GREEN}✅ No Effect.run* found inside services${NC}\n"
fi

# ==============================================================================
# Check 5: Limited Effect.provide calls
# ==============================================================================
echo -e "${BLUE}[5/7] Checking for multiple Effect.provide calls...${NC}"

# Count Effect.provide calls outside main.ts and tests
PROVIDE_COUNT=$(rg "Effect\.provide" src/ --type ts \
  --glob '!src/main.ts' \
  --glob '!**/*.test.ts' \
  --glob '!**/*.spec.ts' \
  --glob '!src/layers/**' \
  -c 2>/dev/null | awk '{s+=$1} END {print s}' || echo "0")

if [ "$PROVIDE_COUNT" -gt 10 ]; then
  echo -e "${YELLOW}⚠️  Found ${PROVIDE_COUNT} Effect.provide calls outside main.ts${NC}"
  echo -e "\n${YELLOW}💡 Consider composing layers and providing once at application edge${NC}\n"
  ((WARNINGS++))
else
  echo -e "${GREEN}✅ Effect.provide usage is reasonable (${PROVIDE_COUNT} calls)${NC}\n"
fi

# ==============================================================================
# Check 6: No 'any' or 'unknown' type assertions
# ==============================================================================
echo -e "${BLUE}[6/7] Checking for unsafe type assertions...${NC}"

# Find dangerous type assertions (exclude test files where type assertions are sometimes necessary)
ASSERTION_RESULTS=$(rg " as (any|unknown|never)" src/services/ src/domain/ src/infrastructure/ --type ts -n \
  --glob '!**/*.test.ts' \
  --glob '!**/*.spec.ts' \
  --glob '!**/TestDoubles.ts' \
  2>/dev/null || true)

if [ -n "$ASSERTION_RESULTS" ]; then
  echo -e "${RED}❌ Found unsafe type assertions:${NC}"
  echo "$ASSERTION_RESULTS"
  echo -e "\n${YELLOW}💡 Fix the underlying type issue instead of using type assertions${NC}\n"
  ((ERRORS++))
else
  echo -e "${GREEN}✅ No unsafe type assertions found${NC}\n"
fi

# ==============================================================================
# Check 7: Verify critical files exist
# ==============================================================================
echo -e "${BLUE}[7/7] Verifying critical Effect files exist...${NC}"

MISSING_FILES=()

# Check for critical Effect files
if [ ! -f "src/main.ts" ]; then
  MISSING_FILES+=("src/main.ts")
fi

if [ ! -f "src/layers/AppLayer.ts" ]; then
  MISSING_FILES+=("src/layers/AppLayer.ts")
fi

if [ ! -f "src/cli/commands.ts" ]; then
  MISSING_FILES+=("src/cli/commands.ts")
fi

if [ ${#MISSING_FILES[@]} -gt 0 ]; then
  echo -e "${RED}❌ Missing critical files:${NC}"
  for file in "${MISSING_FILES[@]}"; do
    echo "  - $file"
  done
  echo ""
  ((ERRORS++))
else
  echo -e "${GREEN}✅ All critical files present${NC}\n"
fi

# ==============================================================================
# Summary
# ==============================================================================
echo -e "${BLUE}===================================${NC}"
echo -e "${BLUE}Summary${NC}"
echo -e "${BLUE}===================================${NC}"

if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
  echo -e "${GREEN}✅ All checks passed! Code is clean.${NC}"
  exit 0
elif [ $ERRORS -eq 0 ]; then
  echo -e "${YELLOW}⚠️  ${WARNINGS} warning(s) found${NC}"
  echo -e "${YELLOW}Consider addressing warnings before merging${NC}"
  exit 0
else
  echo -e "${RED}❌ ${ERRORS} error(s) and ${WARNINGS} warning(s) found${NC}"
  echo -e "${RED}Please fix errors before committing${NC}"
  exit 1
fi
