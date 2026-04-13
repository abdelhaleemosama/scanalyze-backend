#!/bin/bash

# Scanalyze Backend - Database Setup Script
# This script sets up the database with migrations and seed data

set -e  # Exit on error

echo "=========================================="
echo "Scanalyze Backend - Database Setup"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_info() {
    echo -e "${YELLOW}ℹ $1${NC}"
}

# Check if .env file exists
if [ ! -f .env ]; then
    print_error ".env file not found!"
    echo "Please create a .env file with database credentials."
    echo "You can copy .env.example if available."
    exit 1
fi

print_success ".env file found"

# Check if PostgreSQL is accessible
print_info "Checking database connection..."

# Source .env file
export $(cat .env | grep -v '^#' | xargs)

# Try to connect to database
if PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USERNAME -d postgres -c '\q' 2>/dev/null; then
    print_success "Database connection successful"
else
    print_error "Cannot connect to database"
    echo ""
    echo "Please ensure:"
    echo "  1. PostgreSQL is running (try: docker-compose up -d postgres)"
    echo "  2. Database credentials in .env are correct"
    echo "  3. Database host is accessible"
    exit 1
fi

# Check if database exists, create if not
print_info "Checking if database '$DB_NAME' exists..."

if PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USERNAME -lqt | cut -d \| -f 1 | grep -qw $DB_NAME; then
    print_success "Database '$DB_NAME' exists"
else
    print_info "Creating database '$DB_NAME'..."
    PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -p $DB_PORT -U $DB_USERNAME -d postgres -c "CREATE DATABASE $DB_NAME;"
    print_success "Database '$DB_NAME' created"
fi

echo ""
echo "=========================================="
echo "Running Migrations"
echo "=========================================="
echo ""

# Run migrations
if npm run migration:run; then
    print_success "Migrations completed successfully"
else
    print_error "Migration failed"
    exit 1
fi

echo ""
echo "=========================================="
echo "Running Seeds"
echo "=========================================="
echo ""

# Run seeds
if npm run seed; then
    print_success "Seeding completed successfully"
else
    print_error "Seeding failed"
    exit 1
fi

echo ""
echo "=========================================="
echo "Database Setup Complete!"
echo "=========================================="
echo ""
echo "Default users created:"
echo "  Admin:      admin@scanalyze.com / Admin@1234"
echo "  Doctor:     dr.smith@scanalyze.com / Doctor@1234"
echo "  AI Engineer: ai.eng@scanalyze.com / AiEng@1234"
echo ""
echo "You can now start the application with:"
echo "  npm run start:dev"
echo ""
