#!/bin/bash

# Scanalyze Backend Installation Verification Script

echo "=========================================="
echo "Scanalyze Backend - Installation Verification"
echo "=========================================="
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check Node.js
echo -n "Checking Node.js version... "
if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v)
    echo -e "${GREEN}✓${NC} Found: $NODE_VERSION"
else
    echo -e "${RED}✗${NC} Node.js not found. Please install Node.js 20+"
    exit 1
fi

# Check npm
echo -n "Checking npm... "
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm -v)
    echo -e "${GREEN}✓${NC} Found: v$NPM_VERSION"
else
    echo -e "${RED}✗${NC} npm not found"
    exit 1
fi

# Check Docker
echo -n "Checking Docker... "
if command -v docker &> /dev/null; then
    DOCKER_VERSION=$(docker --version | cut -d ' ' -f3 | cut -d ',' -f1)
    echo -e "${GREEN}✓${NC} Found: $DOCKER_VERSION"
else
    echo -e "${YELLOW}⚠${NC} Docker not found (optional, but recommended)"
fi

# Check Docker Compose
echo -n "Checking Docker Compose... "
if command -v docker-compose &> /dev/null; then
    COMPOSE_VERSION=$(docker-compose --version | cut -d ' ' -f4 | cut -d ',' -f1)
    echo -e "${GREEN}✓${NC} Found: $COMPOSE_VERSION"
else
    echo -e "${YELLOW}⚠${NC} Docker Compose not found (optional, but recommended)"
fi

echo ""
echo "=========================================="
echo "Checking Project Files"
echo "=========================================="
echo ""

# Check critical files
FILES=(
    "package.json"
    "tsconfig.json"
    "nest-cli.json"
    ".env.example"
    "Dockerfile"
    "docker-compose.yml"
    "src/main.ts"
    "src/app.module.ts"
    "README.md"
)

for file in "${FILES[@]}"; do
    echo -n "Checking $file... "
    if [ -f "$file" ]; then
        echo -e "${GREEN}✓${NC}"
    else
        echo -e "${RED}✗${NC} Missing"
    fi
done

echo ""
echo "=========================================="
echo "Checking Module Structure"
echo "=========================================="
echo ""

MODULES=(
    "src/modules/auth"
    "src/modules/users"
    "src/modules/patients"
    "src/modules/cases"
    "src/modules/scans"
    "src/modules/inference"
    "src/modules/feedback"
    "src/modules/collaboration"
    "src/modules/reports"
    "src/modules/audit"
    "src/modules/admin"
    "src/modules/storage"
)

for module in "${MODULES[@]}"; do
    echo -n "Checking $module... "
    if [ -d "$module" ]; then
        echo -e "${GREEN}✓${NC}"
    else
        echo -e "${RED}✗${NC} Missing"
    fi
done

echo ""
echo "=========================================="
echo "Checking Dependencies"
echo "=========================================="
echo ""

if [ -d "node_modules" ]; then
    echo -e "${GREEN}✓${NC} node_modules directory exists"
else
    echo -e "${YELLOW}⚠${NC} node_modules not found. Run: npm install"
fi

echo ""
echo "=========================================="
echo "Environment Configuration"
echo "=========================================="
echo ""

if [ -f ".env" ]; then
    echo -e "${GREEN}✓${NC} .env file exists"
else
    echo -e "${YELLOW}⚠${NC} .env file not found. Run: cp .env.example .env"
fi

echo ""
echo "=========================================="
echo "Summary"
echo "=========================================="
echo ""

if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}Next step:${NC} npm install"
fi

if [ ! -f ".env" ]; then
    echo -e "${YELLOW}Next step:${NC} cp .env.example .env (and configure)"
fi

echo ""
echo "To start the application:"
echo "  1. npm install"
echo "  2. cp .env.example .env (and edit with your credentials)"
echo "  3. docker-compose up -d postgres redis"
echo "  4. npm run seed"
echo "  5. npm run start:dev"
echo ""
echo "Access Swagger UI: http://localhost:3000/api/docs"
echo ""
echo "=========================================="
echo "Verification Complete!"
echo "=========================================="
