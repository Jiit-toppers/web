import { defineConfig } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  {
    ignores: ['.next/**','node_modules/**','lib/resources/catalogue.d.mts','lib/study/vault-catalog-data.d.mts','lib/study/vault-catalog-data.mjs','lib/timetable/sem2-even2027.d.mts','lib/timetable/pdf.d.mts'],
  },
]);
