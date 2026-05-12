# RabbitMQ Users Quick Reference

## User Summary

| User | Vhost | Configure | Write | Read | Purpose |
|------|-------|-----------|-------|------|---------|
| **scanalyze-backend** | scanalyze | `.*` | `.*` | `.*` | Backend service (NestJS) - Full permissions |
| **scanalyze-worker** | scanalyze | `` | `` | `inference.*` | AI Worker service (Python) - Read-only |

## Permission Patterns Explained

### Configure Permission
- **`.*`**: Can declare/delete all exchanges, queues, and bindings
- **``** (empty): Cannot declare/delete any resources

### Write Permission
- **`.*`**: Can publish messages to all exchanges
- **``** (empty): Cannot publish messages to any exchange

### Read Permission
- **`.*`**: Can consume messages from all queues
- **`inference.*`**: Can only consume from queues matching pattern "inference.*" (e.g., `inference.jobs`, `inference.jobs.dlq`)
- **``** (empty): Cannot consume messages from any queue

## Backend User (scanalyze-backend)

### Capabilities
✅ Declare exchanges (`scanalyze.inference`, `scanalyze.scan-ingestion`)  
✅ Declare queues (`inference.jobs`, `scan-ingestion.jobs`, DLQs)  
✅ Publish messages to any exchange  
✅ Consume messages from any queue  
✅ Delete exchanges and queues  
✅ Create bindings  

### Use Cases
- Publishing inference job messages
- Publishing scan ingestion messages
- Declaring message infrastructure (exchanges, queues, bindings)
- Consuming callback retry messages
- Managing dead letter queues
- Administrative operations

### Environment Variables
```bash
RABBITMQ_USER=scanalyze-backend
RABBITMQ_PASSWORD=<secure-password>
# or
RABBITMQ_BACKEND_USER=scanalyze-backend
RABBITMQ_BACKEND_PASSWORD=<secure-password>
```

## Worker User (scanalyze-worker)

### Capabilities
✅ Consume messages from `inference.jobs` queue  
✅ Consume messages from `inference.jobs.dlq` queue  
✅ Acknowledge/reject messages  
❌ Cannot declare exchanges or queues  
❌ Cannot publish messages  
❌ Cannot consume from `scan-ingestion.jobs` queue  
❌ Cannot consume from `callback.retry` queue  
❌ Cannot delete any resources  

### Use Cases
- Consuming inference job messages
- Processing AI inference tasks
- Acknowledging successful job completion
- Rejecting failed jobs (with or without requeue)

### Environment Variables
```bash
RABBITMQ_WORKER_USER=scanalyze-worker
RABBITMQ_WORKER_PASSWORD=<secure-password>
```

## Queue Access Matrix

| Queue | Backend User | Worker User |
|-------|--------------|-------------|
| `inference.jobs` | ✅ Read/Write | ✅ Read-only |
| `inference.jobs.dlq` | ✅ Read/Write | ✅ Read-only |
| `scan-ingestion.jobs` | ✅ Read/Write | ❌ No access |
| `scan-ingestion.jobs.dlq` | ✅ Read/Write | ❌ No access |
| `callback.retry` | ✅ Read/Write | ❌ No access |

## Setup Commands

### Create Users
```bash
# Backend user
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-backend <password>

# Worker user
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-worker <password>
```

### Set Permissions
```bash
# Backend user (full permissions)
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze \
  scanalyze-backend ".*" ".*" ".*"

# Worker user (read-only on inference.* queues)
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze \
  scanalyze-worker "" "" "inference.*"
```

### Verify Permissions
```bash
# List all permissions
docker exec scanalyze-rabbitmq rabbitmqctl list_permissions -p scanalyze

# List specific user permissions
docker exec scanalyze-rabbitmq rabbitmqctl list_user_permissions scanalyze-backend
docker exec scanalyze-rabbitmq rabbitmqctl list_user_permissions scanalyze-worker
```

## Security Notes

### Principle of Least Privilege
- **Backend**: Needs full permissions to manage infrastructure and publish messages
- **Worker**: Only needs read access to consume jobs - cannot accidentally delete queues or publish messages

### Password Requirements
- Minimum 32 characters
- Mix of uppercase, lowercase, numbers, and symbols
- Use `openssl rand -base64 32` to generate secure passwords
- Store in secrets manager (AWS Secrets Manager, HashiCorp Vault, etc.)

### Production Checklist
- [ ] Use strong, randomly generated passwords
- [ ] Store credentials in secrets manager
- [ ] Enable TLS/SSL for connections
- [ ] Rotate passwords every 90 days
- [ ] Monitor failed authentication attempts
- [ ] Use separate credentials for each environment (dev, staging, prod)

## Common Operations

### Change Password
```bash
# Backend user
docker exec scanalyze-rabbitmq rabbitmqctl change_password scanalyze-backend <new-password>

# Worker user
docker exec scanalyze-rabbitmq rabbitmqctl change_password scanalyze-worker <new-password>
```

### Delete User
```bash
docker exec scanalyze-rabbitmq rabbitmqctl delete_user <username>
```

### Clear Permissions
```bash
docker exec scanalyze-rabbitmq rabbitmqctl clear_permissions -p scanalyze <username>
```

## Troubleshooting

### Worker Cannot Access Queue
**Error**: `access to queue 'scan-ingestion.jobs' refused`

**Cause**: Worker user only has read access to `inference.*` queues

**Solution**: This is expected behavior. Worker should only consume from inference queues.

### Backend Cannot Publish
**Error**: `access to exchange 'scanalyze.inference' refused`

**Cause**: Backend user doesn't have write permissions

**Solution**: Verify permissions are set correctly:
```bash
docker exec scanalyze-rabbitmq rabbitmqctl list_user_permissions scanalyze-backend
```

### Authentication Failed
**Error**: `authentication failed`

**Cause**: Incorrect username or password

**Solution**: 
1. Verify credentials in `.env` file
2. Test authentication:
```bash
docker exec scanalyze-rabbitmq rabbitmqctl authenticate_user <username> <password>
```

## Related Documentation

- [RabbitMQ User Setup Guide](./RABBITMQ_USER_SETUP.md) - Detailed setup instructions
- [RabbitMQ Security Configuration](./RABBITMQ_SECURITY.md) - TLS and security best practices
- [RabbitMQ Access Control](https://www.rabbitmq.com/access-control.html) - Official documentation

---

**Quick Reference Version**: 1.0  
**Last Updated**: 2024
