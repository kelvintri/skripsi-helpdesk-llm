import { createFileRoute } from '@tanstack/react-router'
import { sql } from 'drizzle-orm'

import { db } from '#/db'
import { logger } from '#/lib/logger'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => {
        const timestamp = new Date().toISOString()

        try {
          await db.execute(sql`SELECT 1`)
          return Response.json(
            {
              status: 'ok',
              database: 'connected',
              timestamp,
            },
            {
              status: 200,
              headers: {
                'Cache-Control': 'no-store',
              },
            },
          )
        } catch (error) {
          logger.error(
            { error },
            'Health check failed: PostgreSQL connection unavailable',
          )
          return Response.json(
            {
              status: 'degraded',
              database: 'disconnected',
              timestamp,
            },
            {
              status: 503,
              headers: {
                'Cache-Control': 'no-store',
              },
            },
          )
        }
      },
    },
  },
})
