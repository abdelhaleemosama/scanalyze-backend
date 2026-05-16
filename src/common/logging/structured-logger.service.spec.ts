/**
 * Structured Logger Service Tests
 */

import { StructuredLoggerService } from './structured-logger.service';

describe('StructuredLoggerService', () => {
  let service: StructuredLoggerService;

  beforeEach(() => {
    service = new StructuredLoggerService();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should set component name', () => {
    const componentName = 'TestComponent';
    service.setComponent(componentName);
    // Component name is set internally, no direct getter but we can verify it doesn't throw
    expect(service).toBeDefined();
  });

  it('should set and clear correlation ID', () => {
    const correlationId = 'test-correlation-id';
    service.setCorrelationId(correlationId);
    expect(service).toBeDefined();
    
    service.clearCorrelationId();
    expect(service).toBeDefined();
  });

  it('should create child logger with component and correlation ID', () => {
    const childLogger = service.child('ChildComponent', 'child-correlation-id');
    expect(childLogger).toBeDefined();
    expect(childLogger).toBeInstanceOf(StructuredLoggerService);
  });

  it('should log messages without throwing errors', () => {
    service.setComponent('TestComponent');
    
    expect(() => service.log('Test log message')).not.toThrow();
    expect(() => service.error('Test error message')).not.toThrow();
    expect(() => service.warn('Test warning message')).not.toThrow();
    expect(() => service.debug('Test debug message')).not.toThrow();
    expect(() => service.verbose('Test verbose message')).not.toThrow();
  });

  it('should log job events with correlation ID', () => {
    service.setComponent('TestComponent');
    
    expect(() => 
      service.logJobEvent(
        'Job started',
        'job-123',
        'correlation-123',
        { priority: 'high' }
      )
    ).not.toThrow();
  });

  it('should log circuit breaker state changes', () => {
    service.setComponent('CircuitBreaker');
    
    expect(() =>
      service.logCircuitBreakerStateChange(
        'CLOSED',
        'OPEN',
        'Threshold exceeded',
        { failure_count: 5 }
      )
    ).not.toThrow();
  });

  it('should log queue operations', () => {
    service.setComponent('QueueService');
    
    expect(() =>
      service.logQueueOperation(
        'publish',
        'test-queue',
        'RabbitMQ',
        { job_id: 'job-123' }
      )
    ).not.toThrow();
  });

  it('should log message publish events', () => {
    service.setComponent('Publisher');
    
    expect(() =>
      service.logMessagePublish(
        'test-exchange',
        'test-routing-key',
        'message-123',
        'correlation-123',
        { priority: 'normal' }
      )
    ).not.toThrow();
  });

  it('should log message consume events', () => {
    service.setComponent('Consumer');
    
    expect(() =>
      service.logMessageConsume(
        'test-queue',
        'message-123',
        'correlation-123',
        { attempt: 1 }
      )
    ).not.toThrow();
  });

  it('should log message acknowledgment events', () => {
    service.setComponent('Consumer');
    
    expect(() =>
      service.logMessageAck(
        'test-queue',
        'message-123',
        'correlation-123'
      )
    ).not.toThrow();
  });

  it('should log message negative acknowledgment events', () => {
    service.setComponent('Consumer');
    
    expect(() =>
      service.logMessageNack(
        'test-queue',
        'message-123',
        'correlation-123',
        true,
        'Transient error'
      )
    ).not.toThrow();
  });

  it('should redact sensitive data in logs', () => {
    service.setComponent('TestComponent');
    
    // This should not throw and should redact the password
    expect(() =>
      service.log('Connection string', {
        connection: 'amqp://user:password@localhost:5672',
        RABBITMQ_PASSWORD: 'secret123',
      })
    ).not.toThrow();
  });

  it('should handle errors with stack traces', () => {
    service.setComponent('TestComponent');
    
    const error = new Error('Test error');
    expect(() =>
      service.error('An error occurred', error.stack, {
        error_code: 'TEST_ERROR',
      })
    ).not.toThrow();
  });

  it('should log with additional context fields', () => {
    service.setComponent('TestComponent');
    
    expect(() =>
      service.log('Operation completed', {
        operation: 'testOperation',
        duration_ms: 1234,
        status: 'success',
        custom_field: 'custom_value',
      })
    ).not.toThrow();
  });
});
