import { Injectable } from '@nestjs/common';

interface MetricData {
  timestamp: number;
  value: number;
}

@Injectable()
export class MetricsService {
  private metrics: Map<string, MetricData[]> = new Map();
  private readonly maxDataPoints = 1000;

  recordMetric(name: string, value: number) {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }

    const data = this.metrics.get(name)!;
    data.push({
      timestamp: Date.now(),
      value,
    });

    // Keep only recent data points
    if (data.length > this.maxDataPoints) {
      data.shift();
    }
  }

  getMetric(name: string, timeRange?: { start: number; end: number }) {
    const data = this.metrics.get(name) || [];

    if (!timeRange) {
      return data;
    }

    return data.filter(
      (d) => d.timestamp >= timeRange.start && d.timestamp <= timeRange.end,
    );
  }

  getMetricStats(name: string, timeRange?: { start: number; end: number }) {
    const data = this.getMetric(name, timeRange);

    if (data.length === 0) {
      return {
        count: 0,
        min: 0,
        max: 0,
        avg: 0,
        sum: 0,
      };
    }

    const values = data.map((d) => d.value);
    const sum = values.reduce((a, b) => a + b, 0);

    return {
      count: data.length,
      min: Math.min(...values),
      max: Math.max(...values),
      avg: sum / data.length,
      sum,
    };
  }

  getAllMetrics() {
    const result = {};
    
    for (const [name, data] of this.metrics.entries()) {
      result[name] = {
        current: data[data.length - 1]?.value || 0,
        stats: this.getMetricStats(name),
      };
    }

    return result;
  }

  clearMetric(name: string) {
    this.metrics.delete(name);
  }

  clearAllMetrics() {
    this.metrics.clear();
  }
}
