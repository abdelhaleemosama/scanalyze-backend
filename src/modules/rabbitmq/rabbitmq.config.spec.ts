import {
  RabbitMQConfigFactory,
  RabbitMQCircuitBreaker,
  CircuitBreakerState,
  RABBITMQ_CONFIG,
} from './rabbitmq.config';

describe('RabbitMQCircuitBreaker', () => {
  let circuitBreaker: RabbitMQCircuitBreaker;

  beforeEach(() => {
    circuitBreaker = new RabbitMQCircuitBreaker();
  });

  describe('Initial State', () => {
    it('should start in CLOSED state', () => {
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.getStateValue()).toBe(0);
      expect(circuitBreaker.getFailureCount()).toBe(0);
      expect(circuitBreaker.getLastFailureTime()).toBeNull();
    });

    it('should allow requests in CLOSED state', () => {
      expect(circuitBreaker.allowRequest()).toBe(true);
    });
  });

  describe('Failure Recording', () => {
    it('should increment failure count on recordFailure', () => {
      const error = new Error('Connection failed');
      circuitBreaker.recordFailure(error);
      expect(circuitBreaker.getFailureCount()).toBe(1);
      expect(circuitBreaker.getLastFailureTime()).not.toBeNull();
    });

    it('should open circuit after 5 consecutive failures', () => {
      const error = new Error('Connection failed');

      // Record 4 failures - should stay CLOSED
      for (let i = 0; i < 4; i++) {
        circuitBreaker.recordFailure(error);
        expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      }

      // 5th failure should open the circuit
      circuitBreaker.recordFailure(error);
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);
      expect(circuitBreaker.getFailureCount()).toBe(5);
    });

    it('should block requests when circuit is OPEN', () => {
      const error = new Error('Connection failed');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(error);
      }

      expect(circuitBreaker.allowRequest()).toBe(false);
    });
  });

  describe('Success Recording', () => {
    it('should reset failure count on recordSuccess', () => {
      const error = new Error('Connection failed');

      circuitBreaker.recordFailure(error);
      circuitBreaker.recordFailure(error);
      expect(circuitBreaker.getFailureCount()).toBe(2);

      circuitBreaker.recordSuccess();
      expect(circuitBreaker.getFailureCount()).toBe(0);
      expect(circuitBreaker.getLastFailureTime()).toBeNull();
    });

    it('should close circuit from HALF_OPEN on success', () => {
      const error = new Error('Connection failed');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(error);
      }

      // Wait for timeout and transition to HALF_OPEN
      jest.useFakeTimers();
      jest.advanceTimersByTime(60000);
      circuitBreaker.allowRequest(); // This transitions to HALF_OPEN

      // Record success should close the circuit
      circuitBreaker.recordSuccess();
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);

      jest.useRealTimers();
    });
  });

  describe('Circuit Reset Timeout', () => {
    it('should transition from OPEN to HALF_OPEN after 60 seconds', () => {
      const error = new Error('Connection failed');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(error);
      }
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);

      // Should still be blocked immediately
      expect(circuitBreaker.allowRequest()).toBe(false);

      // Advance time by 60 seconds
      jest.useFakeTimers();
      jest.advanceTimersByTime(60000);

      // Should now allow request and transition to HALF_OPEN
      expect(circuitBreaker.allowRequest()).toBe(true);
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.HALF_OPEN);

      jest.useRealTimers();
    });

    it('should allow one request in HALF_OPEN state', () => {
      const error = new Error('Connection failed');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(error);
      }

      // Transition to HALF_OPEN
      jest.useFakeTimers();
      jest.advanceTimersByTime(60000);
      circuitBreaker.allowRequest();

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.HALF_OPEN);
      expect(circuitBreaker.allowRequest()).toBe(true);

      jest.useRealTimers();
    });
  });

  describe('Manual Reset', () => {
    it('should reset circuit to CLOSED state', () => {
      const error = new Error('Connection failed');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(error);
      }
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);

      // Manual reset
      circuitBreaker.reset();
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.getFailureCount()).toBe(0);
      expect(circuitBreaker.getLastFailureTime()).toBeNull();
      expect(circuitBreaker.allowRequest()).toBe(true);
    });
  });

  describe('State Values', () => {
    it('should return correct numeric values for states', () => {
      expect(circuitBreaker.getStateValue()).toBe(0); // CLOSED

      const error = new Error('Connection failed');
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(error);
      }
      expect(circuitBreaker.getStateValue()).toBe(1); // OPEN

      jest.useFakeTimers();
      jest.advanceTimersByTime(60000);
      circuitBreaker.allowRequest();
      expect(circuitBreaker.getStateValue()).toBe(2); // HALF_OPEN

      jest.useRealTimers();
    });
  });
});

describe('RabbitMQConfigFactory', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('Configuration Validation', () => {
    it('should throw error if RABBITMQ_PASSWORD is not set', () => {
      delete process.env.RABBITMQ_PASSWORD;

      expect(() => RabbitMQConfigFactory.createConfig()).toThrow(
        'RABBITMQ_PASSWORD environment variable is required',
      );
    });

    it('should throw error if RABBITMQ_PASSWORD is empty string', () => {
      process.env.RABBITMQ_PASSWORD = '';

      expect(() => RabbitMQConfigFactory.createConfig()).toThrow(
        'RABBITMQ_PASSWORD environment variable is required',
      );
    });

    it('should throw error if RABBITMQ_PASSWORD is whitespace only', () => {
      process.env.RABBITMQ_PASSWORD = '   ';

      expect(() => RabbitMQConfigFactory.createConfig()).toThrow(
        'RABBITMQ_PASSWORD environment variable is required',
      );
    });

    it('should not throw error if RABBITMQ_PASSWORD is set', () => {
      process.env.RABBITMQ_PASSWORD = 'test-password';

      expect(() => RabbitMQConfigFactory.createConfig()).not.toThrow();
    });
  });

  describe('Default Configuration Values', () => {
    beforeEach(() => {
      process.env.RABBITMQ_PASSWORD = 'test-password';
    });

    it('should use default values when environment variables are not set', () => {
      delete process.env.RABBITMQ_HOST;
      delete process.env.RABBITMQ_PORT;
      delete process.env.RABBITMQ_USER;
      delete process.env.RABBITMQ_VHOST;

      const config = RabbitMQConfigFactory.createConfig();

      expect(config.uri).toContain('localhost');
      expect(config.uri).toContain('5672');
      expect(config.uri).toContain('scanalyze');
      expect(config.uri).toContain('test-password');
    });

    it('should use environment variables when set', () => {
      process.env.RABBITMQ_HOST = 'rabbitmq.example.com';
      process.env.RABBITMQ_PORT = '5673';
      process.env.RABBITMQ_USER = 'custom-user';
      process.env.RABBITMQ_VHOST = 'custom-vhost';
      process.env.RABBITMQ_PASSWORD = 'custom-password';

      const config = RabbitMQConfigFactory.createConfig();

      expect(config.uri).toContain('rabbitmq.example.com');
      expect(config.uri).toContain('5673');
      expect(config.uri).toContain('custom-user');
      expect(config.uri).toContain('custom-password');
      expect(config.uri).toContain('custom-vhost');
    });
  });

  describe('Exchange and Queue Names', () => {
    it('should return default exchange names', () => {
      expect(RabbitMQConfigFactory.getInferenceExchange()).toBe(
        'scanalyze.inference',
      );
      expect(RabbitMQConfigFactory.getScanIngestionExchange()).toBe(
        'scanalyze.scan-ingestion',
      );
    });

    it('should return custom exchange names from environment', () => {
      process.env.RABBITMQ_EXCHANGE_INFERENCE = 'custom.inference';
      process.env.RABBITMQ_EXCHANGE_SCAN_INGESTION = 'custom.scan';

      expect(RabbitMQConfigFactory.getInferenceExchange()).toBe(
        'custom.inference',
      );
      expect(RabbitMQConfigFactory.getScanIngestionExchange()).toBe(
        'custom.scan',
      );
    });

    it('should return default queue names', () => {
      expect(RabbitMQConfigFactory.getInferenceQueue()).toBe('inference.jobs');
      expect(RabbitMQConfigFactory.getInferenceDLQ()).toBe('inference.jobs.dlq');
      expect(RabbitMQConfigFactory.getScanIngestionQueue()).toBe(
        'scan-ingestion.jobs',
      );
      expect(RabbitMQConfigFactory.getScanIngestionDLQ()).toBe(
        'scan-ingestion.jobs.dlq',
      );
      expect(RabbitMQConfigFactory.getCallbackRetryQueue()).toBe(
        'callback.retry',
      );
    });

    it('should return custom queue names from environment', () => {
      process.env.RABBITMQ_QUEUE_INFERENCE = 'custom.inference.queue';
      process.env.RABBITMQ_QUEUE_INFERENCE_DLQ = 'custom.inference.dlq';
      process.env.RABBITMQ_QUEUE_SCAN_INGESTION = 'custom.scan.queue';
      process.env.RABBITMQ_QUEUE_SCAN_INGESTION_DLQ = 'custom.scan.dlq';
      process.env.RABBITMQ_QUEUE_CALLBACK_RETRY = 'custom.callback';

      expect(RabbitMQConfigFactory.getInferenceQueue()).toBe(
        'custom.inference.queue',
      );
      expect(RabbitMQConfigFactory.getInferenceDLQ()).toBe('custom.inference.dlq');
      expect(RabbitMQConfigFactory.getScanIngestionQueue()).toBe(
        'custom.scan.queue',
      );
      expect(RabbitMQConfigFactory.getScanIngestionDLQ()).toBe('custom.scan.dlq');
      expect(RabbitMQConfigFactory.getCallbackRetryQueue()).toBe(
        'custom.callback',
      );
    });
  });

  describe('Exponential Backoff', () => {
    it('should calculate correct backoff delays', () => {
      expect(RabbitMQConfigFactory.calculateBackoffDelay(0)).toBe(1000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(1)).toBe(2000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(2)).toBe(4000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(3)).toBe(8000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(4)).toBe(16000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(5)).toBe(32000);
    });

    it('should cap at maximum delay for attempts beyond array length', () => {
      expect(RabbitMQConfigFactory.calculateBackoffDelay(6)).toBe(32000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(10)).toBe(32000);
      expect(RabbitMQConfigFactory.calculateBackoffDelay(100)).toBe(32000);
    });
  });

  describe('Feature Flag', () => {
    it('should return false when ENABLE_RABBITMQ is not set', () => {
      delete process.env.ENABLE_RABBITMQ;
      expect(RabbitMQConfigFactory.isEnabled()).toBe(false);
    });

    it('should return false when ENABLE_RABBITMQ is false', () => {
      process.env.ENABLE_RABBITMQ = 'false';
      expect(RabbitMQConfigFactory.isEnabled()).toBe(false);
    });

    it('should return true when ENABLE_RABBITMQ is true', () => {
      process.env.ENABLE_RABBITMQ = 'true';
      expect(RabbitMQConfigFactory.isEnabled()).toBe(true);
    });
  });

  describe('Circuit Breaker Instance', () => {
    it('should return the same circuit breaker instance', () => {
      const cb1 = RabbitMQConfigFactory.getCircuitBreaker();
      const cb2 = RabbitMQConfigFactory.getCircuitBreaker();

      expect(cb1).toBe(cb2);
    });
  });
});

describe('RABBITMQ_CONFIG Constants', () => {
  it('should export correct routing keys', () => {
    expect(RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE).toBe('job.inference');
    expect(RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE_FAILED).toBe(
      'job.inference.failed',
    );
    expect(RABBITMQ_CONFIG.ROUTING_KEY_SCAN).toBe('job.scan');
    expect(RABBITMQ_CONFIG.ROUTING_KEY_SCAN_FAILED).toBe('job.scan.failed');
  });

  it('should export correct message TTL values', () => {
    expect(RABBITMQ_CONFIG.INFERENCE_MESSAGE_TTL).toBe(7200000); // 2 hours
    expect(RABBITMQ_CONFIG.SCAN_INGESTION_MESSAGE_TTL).toBe(600000); // 10 minutes
  });

  it('should export correct priority levels', () => {
    expect(RABBITMQ_CONFIG.PRIORITY_URGENT).toBe(10);
    expect(RABBITMQ_CONFIG.PRIORITY_NORMAL).toBe(5);
    expect(RABBITMQ_CONFIG.PRIORITY_LOW).toBe(1);
  });

  it('should export correct retry configuration', () => {
    expect(RABBITMQ_CONFIG.MAX_RETRIES).toBe(3);
    expect(RABBITMQ_CONFIG.RETRY_DELAYS).toEqual([
      1000, 2000, 4000, 8000, 16000, 32000,
    ]);
  });

  it('should export correct circuit breaker configuration', () => {
    expect(RABBITMQ_CONFIG.CIRCUIT_BREAKER_THRESHOLD).toBe(5);
    expect(RABBITMQ_CONFIG.CIRCUIT_BREAKER_RESET_TIMEOUT).toBe(60000);
  });
});
