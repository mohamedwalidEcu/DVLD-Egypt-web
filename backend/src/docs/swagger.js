import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as parseYaml } from 'js-yaml';
import swaggerUi from 'swagger-ui-express';

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
let cachedSpec = null;

/**
 * Loads and caches the OpenAPI 3.0 YAML contract for Swagger UI and JSON export.
 */
export function getOpenApiSpec() {
  if (cachedSpec) return cachedSpec;

  const candidates = [
    path.resolve(CURRENT_DIR, './openapi.yaml'),
    path.resolve(CURRENT_DIR, '../../../docs/api/openapi.yaml'),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      cachedSpec = parseYaml(fs.readFileSync(filePath, 'utf8'));
      return cachedSpec;
    }
  }

  throw new Error('OpenAPI specification file (openapi.yaml) not found');
}

const SWAGGER_CDN_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.18.2';

/**
 * Mounts interactive Swagger UI (/api/docs) and raw OpenAPI JSON (/api/docs.json).
 */
export function mountSwaggerDocs(app) {
  const spec = getOpenApiSpec();
  const uiOptions = process.env.VERCEL
    ? {
        customSiteTitle: 'DVLD Egypt API — Swagger Docs',
        explorer: true,
        customCssUrl: `${SWAGGER_CDN_BASE}/swagger-ui.min.css`,
        customJs: [
          `${SWAGGER_CDN_BASE}/swagger-ui-bundle.min.js`,
          `${SWAGGER_CDN_BASE}/swagger-ui-standalone-preset.min.js`,
        ],
      }
    : {
        customSiteTitle: 'DVLD Egypt API — Swagger Docs',
        explorer: true,
      };

  app.get('/api/docs.json', (_req, res) => res.json(spec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec, uiOptions));
}
