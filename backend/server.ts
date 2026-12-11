import 'dotenv/config';
import { createApiApp } from './app.js';
import { gtfsStaticService } from './services/gtfsStaticService.js';

const port = Number(process.env.PORT || 4000);
const app = createApiApp();

gtfsStaticService.warmUp();

app.listen(port, '0.0.0.0', () => {
  console.log(`ZTransit standalone API listening on port ${port}`);
});
