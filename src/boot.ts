import { startRelease } from './release';

void startRelease().then(() => import('./main'));
