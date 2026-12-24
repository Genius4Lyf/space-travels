import { api, endSession } from './_lib/http.js';

export default api({ async POST({ req, res }) { await endSession(req, res); } });
