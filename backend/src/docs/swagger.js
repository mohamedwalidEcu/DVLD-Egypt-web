import fs from 'node:fs';
import path from 'node:path';
import { load as parseYaml } from 'js-yaml';
import swaggerUi from 'swagger-ui-express';

let cachedSpec = null;

/**
 * Loads and caches the OpenAPI 3.0 YAML contract for Swagger UI and JSON export.
 */
export function getOpenApiSpec() {
  if (cachedSpec) return cachedSpec;

  const candidates = [
    path.resolve(import.meta.dirname, './openapi.yaml'),
    path.resolve(import.meta.dirname, '../../../docs/api/openapi.yaml'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      cachedSpec = parseYaml(fs.readFileSync(filePath, 'utf8'));
      return cachedSpec;
    }
  }

  throw new Error('OpenAPI specification file (openapi.yaml) not found');
}

/**
 * Mounts interactive Swagger UI (/api/docs) and raw OpenAPI JSON (/api/docs.json).
 */
export function mountSwaggerDocs(app) {
  const spec = getOpenApiSpec();
  app.get('/api/docs.json', (_req, res) => res.json(spec));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: 'DVLD Egypt API — Swagger Docs',
      explorer: true,
    })
  );
}
