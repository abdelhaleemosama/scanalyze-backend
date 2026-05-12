# RabbitMQ Security Configuration

This document provides comprehensive security configuration guidelines for RabbitMQ in the Scanalyze platform, including user permissions, TLS/SSL setup, and production deployment best practices.

## Table of Contents

1. [User Permissions](#user-permissions)
2. [TLS/SSL Configuration](#tlsssl-configuration)
3. [Production Deployment](#production-deployment)
4. [Security Best Practices](#security-best-practices)
5. [Troubleshooting](#troubleshooting)

---

## User Permissions

### Overview

The Scanalyze platform uses two dedicated RabbitMQ users with different permission levels:

1. **scanalyze-backend**: Full permissions for the NestJS backend service
2. **scanalyze-worker**: Read-only permissions for the Python AI worker service

### User Configuration

#### Backend User (scanalyze-backend)

**Purpose**: Used by the NestJS backend to publish messages, declare exchanges, queues, and manage the message infrastructure.

**Permissions on vhost "scanalyze"**:
- **Configure**: `.*` (can declare/delete exchanges, queues, and bindings)
- **Write**: `.*` (can publish messages to any exchange)
- **Read**: `.*` (can consume messages from any queue)

**Use Cases**:
- Publishing inference job messages
- Publishing scan ingestion messages
- Declaring exchanges and queues
- Managing dead letter queues
- Consuming callback retry messages

#### Worker User (scanalyze-worker)

**Purpose**: Used by the Python AI worker to consume inference job messages.

**Permissions on vhost "scanalyze"**:
- **Configure**: `` (empty - cannot declare/delete resources)
- **Write**: `` (empty - cannot publish messages)
- **Read**: `inference.*` (can only consume from queues matching pattern "inference.*")

**Use Cases**:
- Consuming messages from `inference.jobs` queue
- Acknowledging/rejecting messages
- Reading from inference-related queues only

**Security Rationale**: The worker has minimal permissions following the principle of least privilege. It cannot:
- Declare or delete exchanges/queues
- Publish messages to exchanges
- Read from non-inference queues (e.g., scan-ingestion queues)

### Setting Up Users

#### Option 1: Using the Setup Script

Run the provided setup script after RabbitMQ is running:

```bash
# Set environment variables
export RABBITMQ_HOST=localhost
export RABBITMQ_PORT=15672
export RABBITMQ_USER=admin
export RABBITMQ_PASSWORD=admin_password
export RABBITMQ_VHOST=scanalyze
export RABBITMQ_BACKEND_PASSWORD=your_secure_backend_password
export RABBITMQ_WORKER_PASSWORD=your_secure_worker_password

# Run the setup script
./scripts/setup-rabbitmq-users.sh
```

#### Option 2: Using RabbitMQ Management UI

1. Access the Management UI at `http://localhost:15672`
2. Login with admin credentials
3. Navigate to **Admin** → **Users**
4. Create users:
   - Username: `scanalyze-backend`, Password: (secure password), Tags: (none)
   - Username: `scanalyze-worker`, Password: (secure password), Tags: (none)
5. Navigate to **Admin** → **Virtual Hosts** → **scanalyze**
6. Set permissions for each user as described above

#### Option 3: Using rabbitmqctl CLI

```bash
# Create users
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-backend backend_password
docker exec scanalyze-rabbitmq rabbitmqctl add_user scanalyze-worker worker_password

# Set permissions
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze scanalyze-backend ".*" ".*" ".*"
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze scanalyze-worker "" "" "inference.*"

# Verify permissions
docker exec scanalyze-rabbitmq rabbitmqctl list_permissions -p scanalyze
```

---

## TLS/SSL Configuration

### Overview

TLS encryption is **required** for production deployments to protect message data in transit. RabbitMQ supports TLS for both AMQP connections (port 5671) and the Management UI (port 15671).

### Certificate Requirements

You need the following certificate files:

1. **Server Certificate** (`server_certificate.pem`): The RabbitMQ server's public certificate
2. **Server Private Key** (`server_key.pem`): The RabbitMQ server's private key
3. **CA Certificate** (`ca_certificate.pem`): The Certificate Authority certificate for validating client certificates (optional for mutual TLS)

### Generating Self-Signed Certificates (Development/Testing Only)

**⚠️ WARNING**: Self-signed certificates should NEVER be used in production. Use certificates from a trusted CA.

```bash
# Create certificates directory
mkdir -p config/rabbitmq/certs
cd config/rabbitmq/certs

# Generate CA private key and certificate
openssl req -x509 -newkey rsa:4096 -days 365 -nodes \
  -keyout ca_key.pem -out ca_certificate.pem \
  -subj "/CN=Scanalyze-RabbitMQ-CA"

# Generate server private key
openssl genrsa -out server_key.pem 4096

# Generate certificate signing request
openssl req -new -key server_key.pem -out server_csr.pem \
  -subj "/CN=rabbitmq.scanalyze.local"

# Sign the server certificate with CA
openssl x509 -req -in server_csr.pem -CA ca_certificate.pem \
  -CAkey ca_key.pem -CAcreateserial -out server_certificate.pem \
  -days 365 -sha256

# Set appropriate permissions
chmod 600 server_key.pem ca_key.pem
chmod 644 server_certificate.pem ca_certificate.pem

# Clean up CSR
rm server_csr.pem
```

### Production Certificates

For production, obtain certificates from a trusted Certificate Authority (CA) such as:

- **Let's Encrypt** (free, automated)
- **DigiCert**
- **GlobalSign**
- **AWS Certificate Manager** (if deploying on AWS)

### RabbitMQ TLS Configuration

#### Configuration File (rabbitmq.conf)

Create `config/rabbitmq/rabbitmq.conf`:

```conf
# TLS Configuration for AMQP
listeners.ssl.default = 5671
ssl_options.cacertfile = /etc/rabbitmq/certs/ca_certificate.pem
ssl_options.certfile   = /etc/rabbitmq/certs/server_certificate.pem
ssl_options.keyfile    = /etc/rabbitmq/certs/server_key.pem
ssl_options.verify     = verify_peer
ssl_options.fail_if_no_peer_cert = false

# TLS versions (disable older insecure versions)
ssl_options.versions.1 = tlsv1.3
ssl_options.versions.2 = tlsv1.2

# Cipher suites (strong ciphers only)
ssl_options.ciphers.1 = ECDHE-ECDSA-AES256-GCM-SHA384
ssl_options.ciphers.2 = ECDHE-RSA-AES256-GCM-SHA384
ssl_options.ciphers.3 = ECDHE-ECDSA-AES128-GCM-SHA256
ssl_options.ciphers.4 = ECDHE-RSA-AES128-GCM-SHA256

# Management UI TLS
management.ssl.port       = 15671
management.ssl.cacertfile = /etc/rabbitmq/certs/ca_certificate.pem
management.ssl.certfile   = /etc/rabbitmq/certs/server_certificate.pem
management.ssl.keyfile    = /etc/rabbitmq/certs/server_key.pem

# Disable non-TLS listeners in production (optional but recommended)
# listeners.tcp = none
# management.tcp.port = none
```

#### Docker Compose Configuration

Update `docker-compose.yml` to mount certificates and configuration:

```yaml
services:
  rabbitmq:
    image: rabbitmq:3.12-management-alpine
    container_name: scanalyze-rabbitmq
    environment:
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_USER}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_PASSWORD}
      RABBITMQ_DEFAULT_VHOST: ${RABBITMQ_VHOST:-scanalyze}
    ports:
      - "5671:5671"   # AMQP over TLS
      - "15671:15671" # Management UI over TLS
      # Optionally keep non-TLS ports for internal communication
      - "5672:5672"   # AMQP (disable in production)
      - "15672:15672" # Management UI (disable in production)
    volumes:
      - rabbitmq-data:/var/lib/rabbitmq
      - ./config/rabbitmq/rabbitmq.conf:/etc/rabbitmq/rabbitmq.conf:ro
      - ./config/rabbitmq/certs:/etc/rabbitmq/certs:ro
    networks:
      - scanalyze-network
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
```

### Client Configuration

#### Backend (NestJS)

Update RabbitMQ connection configuration to use TLS:

```typescript
// src/modules/rabbitmq/rabbitmq.config.ts
import * as fs from 'fs';

export const getRabbitMQConfig = () => ({
  uri: process.env.RABBITMQ_USE_TLS === 'true'
    ? `amqps://${process.env.RABBITMQ_USER}:${process.env.RABBITMQ_PASSWORD}@${process.env.RABBITMQ_HOST}:5671/${process.env.RABBITMQ_VHOST}`
    : `amqp://${process.env.RABBITMQ_USER}:${process.env.RABBITMQ_PASSWORD}@${process.env.RABBITMQ_HOST}:5672/${process.env.RABBITMQ_VHOST}`,
  
  connectionInitOptions: {
    wait: true,
    timeout: 10000,
    reject: true,
  },
  
  // TLS options (only used when RABBITMQ_USE_TLS=true)
  ...(process.env.RABBITMQ_USE_TLS === 'true' && {
    socketOptions: {
      cert: fs.readFileSync(process.env.RABBITMQ_CLIENT_CERT_PATH),
      key: fs.readFileSync(process.env.RABBITMQ_CLIENT_KEY_PATH),
      ca: [fs.readFileSync(process.env.RABBITMQ_CA_CERT_PATH)],
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
  }),
});
```

#### AI Worker (Python)

Update Pika connection to use TLS:

```python
# ai_worker/rabbitmq/connection.py
import ssl
import pika

def create_rabbitmq_connection():
    use_tls = os.getenv('RABBITMQ_USE_TLS', 'false').lower() == 'true'
    
    credentials = pika.PlainCredentials(
        os.getenv('RABBITMQ_USER'),
        os.getenv('RABBITMQ_PASSWORD')
    )
    
    if use_tls:
        # TLS configuration
        ssl_context = ssl.create_default_context(
            cafile=os.getenv('RABBITMQ_CA_CERT_PATH')
        )
        ssl_context.load_cert_chain(
            certfile=os.getenv('RABBITMQ_CLIENT_CERT_PATH'),
            keyfile=os.getenv('RABBITMQ_CLIENT_KEY_PATH')
        )
        
        # In production, verify certificates
        if os.getenv('NODE_ENV') == 'production':
            ssl_context.check_hostname = True
            ssl_context.verify_mode = ssl.CERT_REQUIRED
        else:
            ssl_context.check_hostname = False
            ssl_context.verify_mode = ssl.CERT_NONE
        
        connection_params = pika.ConnectionParameters(
            host=os.getenv('RABBITMQ_HOST'),
            port=5671,
            virtual_host=os.getenv('RABBITMQ_VHOST', 'scanalyze'),
            credentials=credentials,
            ssl_options=pika.SSLOptions(ssl_context)
        )
    else:
        # Non-TLS configuration
        connection_params = pika.ConnectionParameters(
            host=os.getenv('RABBITMQ_HOST'),
            port=5672,
            virtual_host=os.getenv('RABBITMQ_VHOST', 'scanalyze'),
            credentials=credentials
        )
    
    return pika.BlockingConnection(connection_params)
```

---

## Production Deployment

### Environment Variables

Add the following environment variables to `.env`:

```bash
# RabbitMQ Connection
RABBITMQ_HOST=rabbitmq.scanalyze.com
RABBITMQ_PORT=5671
RABBITMQ_VHOST=scanalyze
RABBITMQ_USE_TLS=true

# Backend User Credentials
RABBITMQ_BACKEND_USER=scanalyze-backend
RABBITMQ_BACKEND_PASSWORD=<strong-random-password>

# Worker User Credentials
RABBITMQ_WORKER_USER=scanalyze-worker
RABBITMQ_WORKER_PASSWORD=<strong-random-password>

# TLS Certificate Paths
RABBITMQ_CA_CERT_PATH=/etc/ssl/certs/rabbitmq-ca.pem
RABBITMQ_CLIENT_CERT_PATH=/etc/ssl/certs/rabbitmq-client.pem
RABBITMQ_CLIENT_KEY_PATH=/etc/ssl/private/rabbitmq-client-key.pem
```

### Production Checklist

- [ ] Use certificates from a trusted CA (not self-signed)
- [ ] Enable TLS for AMQP connections (port 5671)
- [ ] Enable TLS for Management UI (port 15671)
- [ ] Disable non-TLS ports (5672, 15672) or restrict to internal network only
- [ ] Use strong, randomly generated passwords for all users
- [ ] Store credentials in a secure secrets manager (AWS Secrets Manager, HashiCorp Vault, etc.)
- [ ] Enable certificate validation (`rejectUnauthorized: true` in Node.js, `verify_mode = ssl.CERT_REQUIRED` in Python)
- [ ] Use TLS 1.2 or 1.3 only (disable TLS 1.0 and 1.1)
- [ ] Configure strong cipher suites
- [ ] Set up certificate rotation procedures
- [ ] Enable RabbitMQ audit logging
- [ ] Configure firewall rules to restrict access to RabbitMQ ports
- [ ] Use network segmentation (separate networks for backend and worker)
- [ ] Enable RabbitMQ authentication failure logging
- [ ] Set up monitoring and alerting for failed authentication attempts
- [ ] Regularly update RabbitMQ to the latest stable version

---

## Security Best Practices

### Password Management

1. **Generate Strong Passwords**: Use at least 32 characters with a mix of uppercase, lowercase, numbers, and symbols
   ```bash
   # Generate a secure random password
   openssl rand -base64 32
   ```

2. **Use Secrets Management**: Store credentials in a dedicated secrets manager:
   - AWS Secrets Manager
   - HashiCorp Vault
   - Azure Key Vault
   - Google Cloud Secret Manager

3. **Rotate Credentials Regularly**: Change passwords every 90 days

4. **Never Commit Credentials**: Ensure `.env` files are in `.gitignore`

### Network Security

1. **Use Private Networks**: Deploy RabbitMQ in a private subnet not accessible from the internet

2. **Firewall Rules**: Restrict access to RabbitMQ ports:
   ```bash
   # Allow only backend and worker IPs
   iptables -A INPUT -p tcp --dport 5671 -s <backend-ip> -j ACCEPT
   iptables -A INPUT -p tcp --dport 5671 -s <worker-ip> -j ACCEPT
   iptables -A INPUT -p tcp --dport 5671 -j DROP
   ```

3. **VPN/VPC**: Use VPN or VPC peering for cross-region communication

### Monitoring and Auditing

1. **Enable Audit Logging**: Track all authentication attempts and permission changes

2. **Monitor Failed Logins**: Set up alerts for repeated failed authentication attempts

3. **Log Message Flow**: Track message publishing and consumption patterns

4. **Resource Monitoring**: Monitor queue depths, connection counts, and memory usage

### Principle of Least Privilege

1. **Minimal Permissions**: Grant only the permissions required for each user

2. **Separate Users**: Use different users for different services (backend vs. worker)

3. **Read-Only Where Possible**: The worker user has read-only access to prevent accidental queue deletion

4. **No Admin Tags**: Service users should not have administrator tags

---

## Troubleshooting

### TLS Connection Issues

#### Error: "certificate verify failed"

**Cause**: Certificate validation is failing

**Solutions**:
1. Ensure the CA certificate is correctly configured
2. Verify the server certificate is signed by the CA
3. Check that the certificate hostname matches the connection hostname
4. For development, temporarily disable certificate verification (NOT for production)

#### Error: "handshake failure"

**Cause**: TLS version or cipher suite mismatch

**Solutions**:
1. Ensure both client and server support TLS 1.2 or 1.3
2. Check cipher suite compatibility
3. Update OpenSSL/TLS libraries to the latest version

### Permission Issues

#### Error: "access to vhost 'scanalyze' refused"

**Cause**: User doesn't have access to the vhost

**Solution**:
```bash
# Grant vhost access
docker exec scanalyze-rabbitmq rabbitmqctl set_permissions -p scanalyze <username> ".*" ".*" ".*"
```

#### Error: "access to queue 'scan-ingestion.jobs' refused"

**Cause**: User doesn't have read permissions for the queue

**Solution**: Verify the user's read permission pattern includes the queue name

### Verification Commands

```bash
# List all users
docker exec scanalyze-rabbitmq rabbitmqctl list_users

# List permissions for a vhost
docker exec scanalyze-rabbitmq rabbitmqctl list_permissions -p scanalyze

# List user permissions
docker exec scanalyze-rabbitmq rabbitmqctl list_user_permissions scanalyze-backend

# Test connection with TLS
openssl s_client -connect rabbitmq.scanalyze.com:5671 -CAfile ca_certificate.pem

# Check RabbitMQ logs
docker logs scanalyze-rabbitmq
```

---

## References

- [RabbitMQ TLS Support](https://www.rabbitmq.com/ssl.html)
- [RabbitMQ Access Control](https://www.rabbitmq.com/access-control.html)
- [RabbitMQ Production Checklist](https://www.rabbitmq.com/production-checklist.html)
- [OpenSSL Documentation](https://www.openssl.org/docs/)

---

**Document Version**: 1.0  
**Last Updated**: 2024  
**Maintained By**: Scanalyze DevOps Team
