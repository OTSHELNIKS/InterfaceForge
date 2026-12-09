/// Only recognize Supabase fragments, not ordinary Flutter hash routes.
bool isAuthCallback(Uri uri) {
  if (uri.fragment.startsWith('/')) return false;
  try {
    final values = Uri.splitQueryString(uri.fragment);
    return values.containsKey('access_token') || values.containsKey('error') ||
        values.containsKey('error_code') || values.containsKey('error_description');
  } on FormatException {
    return false;
  }
}
