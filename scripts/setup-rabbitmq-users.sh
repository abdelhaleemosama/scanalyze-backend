#!/bin/bash

# RabbitMQ User Setup Script
# This script creates dedicated users with appropriate permissions for the Scanalyze platform
# Run this script after RabbitMQ is up and running

set -e

# Configuration
RABBITMQ_HOST="${RABBITMQ_HOST:-localhost}"
RABBITMQ_PORT="${RABBITMQ_PORT:-15672}"
RABBITMQ_ADMIN_USER="${RABBITMQ_USER:-admin}"
RABBITMQ_ADMIN_PASSWORD="${RABBITMQ_PASSWORD:-admin}"
RABBITMQ_VHOST="${RABBITMQ_VHOST:-scanalyze}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}=== RabbitMQ User Setup Script ===${NC}"
echo ""

# Function to check if RabbitMQ is ready
check_rabbitmq() {
    echo -e "${YELLOW}Checking RabbitMQ availability...${NC}"
    for i in {1..30}; do
        if curl -s -u "${RABBITMQ_ADMIN_USER}:${RABBITMQ_ADMIN_PASSWORD}" \
            "http://${RABBITMQ_HOST}:${RABBITMQ_PORT}/api/overview" > /dev/null 2>&1; then
            echo -e "${GREEN}✓ RabbitMQ is ready${NC}"
            return 0
        fi
        echo "Waiting for RabbitMQ... (attempt $i/30)"
        sleep 2
    done
    echo -e "${RED}✗ RabbitMQ is not available${NC}"
    exit 1
}

# Function to create user
create_user() {
    local username=$1
    local password=$2
    
    echo -e "${YELLOW}Creating user: ${username}${NC}"
    
    # Create user
    curl -s -u "${RABBITMQ_ADMIN_USER}:${RABBITMQ_ADMIN_PASSWORD}" \
        -X PUT \
        -H "Content-Type: application/json" \
        -d "{\"password\":\"${password}\",\"tags\":\"\"}" \
        "http://${RABBITMQ_HOST}:${RABBITMQ_PORT}/api/users/${username}"
    
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✓ User ${username} created successfully${NC}"
    else
        echo -e "${RED}✗ Failed to create user ${username}${NC}"
        exit 1
    fi
}

# Function to set permissions
set_permissions() {
    local username=$1
    local vhost=$2
    local configure=$3
    local write=$4
    local read=$5
    
    echo -e "${YELLOW}Setting permissions for user: ${username} on vhost: ${vhost}${NC}"
    
    curl -s -u "${RABBITMQ_ADMIN_USER}:${RABBITMQ_ADMIN_PASSWORD}" \
        -X PUT \
        -H "Content-Type: application/json" \
        -d "{\"configure\":\"${configure}\",\"write\":\"${write}\",\"read\":\"${read}\"}" \
        "http://${RABBITMQ_HOST}:${RABBITMQ_PORT}/api/permissions/${vhost}/${username}"
    
    if [ $? -eq 0 ]; then
        echo -e "${GREEN}✓ Permissions set for ${username}${NC}"
        echo "  - Configure: ${configure}"
        echo "  - Write: ${write}"
        echo "  - Read: ${read}"
    else
        echo -e "${RED}✗ Failed to set permissions for ${username}${NC}"
        exit 1
    fi
}

# Main execution
check_rabbitmq

echo ""
echo -e "${GREEN}=== Creating Backend User ===${NC}"
# Create scanalyze-backend user with full permissions
# This user can configure, write, and read all resources on the scanalyze vhost
BACKEND_PASSWORD="${RABBITMQ_BACKEND_PASSWORD:-backend_secure_password}"
create_user "scanalyze-backend" "${BACKEND_PASSWORD}"
set_permissions "scanalyze-backend" "${RABBITMQ_VHOST}" ".*" ".*" ".*"

echo ""
echo -e "${GREEN}=== Creating Worker User ===${NC}"
# Create scanalyze-worker user with read-only permissions on inference queues
# This user can only read from queues matching the pattern "inference.*"
# No configure or write permissions
WORKER_PASSWORD="${RABBITMQ_WORKER_PASSWORD:-worker_secure_password}"
create_user "scanalyze-worker" "${WORKER_PASSWORD}"
set_permissions "scanalyze-worker" "${RABBITMQ_VHOST}" "" "" "inference.*"

echo ""
echo -e "${GREEN}=== User Setup Complete ===${NC}"
echo ""
echo "Summary:"
echo "  - Backend User: scanalyze-backend (full permissions)"
echo "  - Worker User: scanalyze-worker (read-only on inference.* queues)"
echo ""
echo -e "${YELLOW}IMPORTANT: Store these credentials securely!${NC}"
echo "  - Backend Password: ${BACKEND_PASSWORD}"
echo "  - Worker Password: ${WORKER_PASSWORD}"
echo ""
