# RabbitMQ User Setup Guide

This guide explains how to set up RabbitMQ users with appropriate permissions for the Scanalyze platform.

## Overview

The Scanalyze platform uses two dedicated RabbitMQ users:

1. **scanalyze-backend**: Backend service user with full permissions
2. **scanalyze-worker**: AI worker service user with read-only permissions

## User Permissions

### Backend User (scanalyze-backend)

**Vhost**: `scanalyze`

**Permissions**:
- **Configure**: `.*` (full access to declare/delete exchanges, queues, bindings)
- **Write**: `.*` (full access to publish messages to any exchange)
- **Read**: `.*` (full access to consume messages from any queue)

**Purpose**: This user is used by the NestJS backend service to:
- Publish inference job messages to the `scanalyze.inference` exchange
- Publish scan ingestion messages to the `scanalyze.scan-ingestion` exchange
- Declare exchanges, queues, and bindings
- Consume callback retry messages from the `callback.retry` queue
- Manage dead letter queues

### Worker User (scanalyze-worker)

**Vhost**: `scanalyze`

**Permissions**:
- **Configure**: `` (empty - no permission to declare/delete resources)
- **Write**: `` (empty - no permission to publish messages)
- **Read**: `inference.*` (read-only access to queues matching pattern "inference.*")

**Purpose**: This user is used by the Python AI worker service to:
- Consume inference job messages from the `inference.jobs` queue
- Acknowledge or reject messages
- Read from inference-related queues only

**Security Note**: The worker has minimal permissions following the principle of least privilege. It cannot:
- Declare or delete exchanges/queues
- Publish messages to any exchange
- Read from non-inference queues (e.g., `scan-ingestion.jobs`, `callback.retry`)

## Setup Methods

### Method 1: Automated Setup Script (Recommended)

The easiest way to set up users is using the provided setup script.

#### Prerequisites

- RabbitMQ must be running and accessible
- Admin credentials for RabbitMQ
- `curl` command-line tool installed

#### Steps

1. **Set environment variables**:

```bash
export RABBITMQ_HOST=localhost
export RABBITMQ_PORT=15672
export RABBITMQ_USER=admin
export RABBITMQ_PASSWORD=admin_password
export RABBITMQ_VHOST=scanalyze
export RABBITMQ_BACKEND_PASSWORD=your_secure_backend_password
export RABBITMQ_WORKER_PASSWORD=your_secure_worker_password
```

2. **Run the setup script**:

```bash
./scripts/setup-rabbitmq-users.sh
```

3. **Verify the output**:

The script will:
- Check RabbitMQ availability
- Create the `scanalyze-backend` user with full permissions
- Create the `scanalyze-worker` user with read-only permissions
- Display a summary of created users

4. **Store credentials securely**:

Save the generated passwords in your secrets manager or `.env` file:

```bash
# In .env file
RABBITMQ_BACKEND_USER=scanalyze-backend
RABBITMQ_BACKEND_PASSWORD=your_secure_backend_password
RABBITMQ_WORKER_USER=scanalyze-worker
RABBITMQ_WORKER_PASSWORD=your_secure_worker_password
```

### Method 2: RabbitMQ Management UI

#### Steps

1. **Access the Management UI**:
   - Open your browser and navigate to `http://localhost:15672`
   - Login with admin credentials

2. **Create Backend User**:
   - Navigate to **Admin** → **Users**
   - Click **Add a user**
   - Enter:
     - Username: `scanalyze-backend`
     - Password: (generate a secure password)
     - Tags: (leave empty)
   - Click **Add user**

3. **Set Backend User Permissions**:
   - Click on the newly created `scanalyze-backend` user
   - Scroll to **Permissions**
   - Select virtual host: `scanalyze`
   - Set permissions:
     - Configure regexp: `.*`
     - Write regexp: `.*`
     - Read regexp: `.*`
   - Click **Set permission**

4. **Create Worker User**:
   - Navigate to **Admin** → **Users**
   - Click **Add a user**
   - Enter:
     - Username: `scanalyze-worker`
     - Password: (generate a secure password)
     - Tags: (leave empty)
   - Click **Add user**

5. **Set Worker User Permissions**:
   - Click on the newly created `scanalyze-worker` user
   - Scroll to **Permissions**
   - Select virtual host: `scanalyze`
   - Set permissions:
     - Configure regexp: (leave empty)
     - Write regexp: (leave empty)
     - Read regexp: `inference.*`
   - Click **Set permission**

### Method 3: rabbitmqctl CLI

#### Steps

1. **Create users**:

```bash
# Create backend user
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-backend backend_password

# Create worker user
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-worker worker_password
```

2. **Set permissions**:

```bash
# Set backend user permissions (full access)
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze scanalyze-backend ".*" ".*" ".*"

# Set worker user permissions (read-only on inference.* queues)
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze scanalyze-worker "" "" "inference.*"
```

3. **Verify permissions**:

```bash
# List all permissions on the scanalyze vhost
docker exec scanalyze-rabbitmq rabbitmqctl list_permissions -p scanalyze

# Expected output:
# Listing permissions for vhost "scanalyze" ...
# user                tag     configure       write   read
# scanalyze-backend           .*              .*      .*
# scanalyze-worker                                    inference.*
```

### Method 4: RabbitMQ Definitions File

You can use the provided definitions file to bootstrap users and permissions when RabbitMQ starts.

#### Steps

1. **Update passwords in definitions file**:

Edit `config/rabbitmq-definitions.json` and replace `CHANGE_ME_ON_FIRST_RUN` with actual password hashes.

To generate password hashes:

```bash
# Generate password hash for backend user
docker exec scanalyze-rabbitmq rabbitmqctl hash_password backend_password

# Generate password hash for worker user
docker exec scanalyze-rabbitmq rabbitmqctl hash_password worker_password
```

2. **Mount definitions file in docker-compose.yml**:

```yaml
services:
  rabbitmq:
    image: rabbitmq:3.12-management-alpine
    volumes:
      - ./config/rabbitmq-definitions.json:/etc/rabbitmq/definitions.json:ro
    environment:
      RABBITMQ_SERVER_ADDITIONAL_ERL_ARGS: -rabbitmq_management load_definitions "/etc/rabbitmq/definitions.json"
```

3. **Restart RabbitMQ**:

```bash
docker-compose restart rabbitmq
```

## Verification

### Verify User Creation

```bash
# List all users
docker exec scanalyze-rabbitmq rabbitmqctl list_users

# Expected output:
# Listing users ...
# user                tags
# admin               [administrator]
# scanalyze-backend   []
# scanalyze-worker    []
```

### Verify Permissions

```bash
# List permissions for scanalyze vhost
docker exec scanalyze-rabbitmq rabbitmqctl list_permissions -p scanalyze

# Expected output:
# Listing permissions for vhost "scanalyze" ...
# user                tag     configure       write   read
# scanalyze-backend           .*              .*      .*
# scanalyze-worker                                    inference.*
```

### Test Backend User Connection

```bash
# Test connection using backend credentials
docker exec scanalyze-rabbitmq rabbitmqctl authenticate_user scanalyze-backend backend_password

# Expected output:
# Authenticating user "scanalyze-backend" ...
# Success
```

### Test Worker User Connection

```bash
# Test connection using worker credentials
docker exec scanalyze-rabbitmq rabbitmqctl authenticate_user scanalyze-worker worker_password

# Expected output:
# Authenticating user "scanalyze-worker" ...
# Success
```

## Security Best Practices

### Password Generation

Generate strong, random passwords:

```bash
# Generate a 32-character random password
openssl rand -base64 32

# Or use a password manager like 1Password, LastPass, or Bitwarden
```

### Password Storage

**Never commit passwords to version control!**

Store passwords securely:

1. **Development**: Use `.env` file (ensure it's in `.gitignore`)
2. **Production**: Use a secrets manager:
   - AWS Secrets Manager
   - HashiCorp Vault
   - Azure Key Vault
   - Google Cloud Secret Manager

### Password Rotation

Rotate passwords regularly (recommended: every 90 days):

```bash
# Change backend user password
docker exec scanalyze-rabbitmq rabbitmqctl change_password scanalyze-backend new_password

# Change worker user password
docker exec scanalyze-rabbitmq rabbitmqctl change_password scanalyze-worker new_password
```

After changing passwords, update:
1. Environment variables in `.env`
2. Secrets in your secrets manager
3. Restart services to pick up new credentials

## Troubleshooting

### Error: "access to vhost 'scanalyze' refused"

**Cause**: User doesn't have access to the vhost.

**Solution**: Grant vhost access:

```bash
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze <username> ".*" ".*" ".*"
```

### Error: "access to queue 'scan-ingestion.jobs' refused for user 'scanalyze-worker'"

**Cause**: Worker user is trying to access a queue outside its read permission pattern.

**Explanation**: This is expected behavior. The worker user only has read access to queues matching `inference.*`. It cannot access `scan-ingestion.jobs`.

**Solution**: If the worker needs access to other queues, update its read permission pattern:

```bash
# Grant read access to both inference.* and scan-ingestion.* queues
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze scanalyze-worker "" "" "inference.*|scan-ingestion.*"
```

### Error: "User 'scanalyze-backend' already exists"

**Cause**: User was already created.

**Solution**: Either delete and recreate, or just update permissions:

```bash
# Option 1: Delete and recreate
docker exec scanalyze-rabbitmq rabbitmqctl delete_user scanalyze-backend
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-backend new_password

# Option 2: Just update permissions
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze scanalyze-backend ".*" ".*" ".*"
```

### Error: "Failed to connect to RabbitMQ"

**Cause**: RabbitMQ is not running or not accessible.

**Solution**: Check RabbitMQ status:

```bash
# Check if container is running
docker ps | grep rabbitmq

# Check RabbitMQ logs
docker logs scanalyze-rabbitmq

# Restart RabbitMQ
docker-compose restart rabbitmq
```

## Next Steps

After setting up users:

1. **Update environment variables**: Add credentials to `.env` file
2. **Configure backend**: Update backend RabbitMQ connection configuration
3. **Configure worker**: Update worker RabbitMQ connection configuration
4. **Test connections**: Verify both services can connect with their respective credentials
5. **Enable TLS**: For production, follow the [TLS Configuration Guide](./RABBITMQ_SECURITY.md#tlsssl-configuration)

## Related Documentation

- [RabbitMQ Security Configuration](./RABBITMQ_SECURITY.md) - Comprehensive security guide including TLS setup
- [RabbitMQ Operations Runbook](./RABBITMQ_OPERATIONS.md) - Operational procedures and troubleshooting
- [RabbitMQ Access Control Documentation](https://www.rabbitmq.com/access-control.html) - Official RabbitMQ documentation

---

**Document Version**: 1.0  
**Last Updated**: 2024  
**Maintained By**: Scanalyze DevOps Team
