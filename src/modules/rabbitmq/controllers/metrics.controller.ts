/**
 * Metrics Controller
 * 
 * This controller exposes the /metrics endpoint for Prometheus scraping.
 * 
 * Requirements:
 * - REQ-14.1: Expose Prometheus metrics endpoint at /metrics
 */

import { Controller, Get, Header } from '@nestjs/common';
import { PrometheusMetricsService } from '../services/prometheus-metrics.service';

@Controller()
export class MetricsController {
  constructor(private readonly metricsService: PrometheusMetricsService) {}

  /**
   * Expose Prometheus metrics endpoint
   * 
   * Requirement 14.1: Expose Prometheus metrics endpoint at /metrics
   * 
   * @returns Prometheus-formatted metrics
   */
  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async getMetrics(): Promise<string> {
    return this.metricsService.getMetrics();
  }
}
