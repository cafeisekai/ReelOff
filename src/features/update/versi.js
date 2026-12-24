// Versi aplikasi yang terpasang, dibaca dari app.json.
import app from '../../../app.json';

export const VERSION = app.expo.version;
export const VERSION_CODE = app.expo.android.versionCode;
