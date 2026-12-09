import 'package:web/web.dart' as web;
import 'auth_callback.dart';

/// Capture and remove the credentials before Flutter's hash router sees them.
Uri? takeWebAuthCallback() {
  final uri = Uri.base;
  if (!isAuthCallback(uri)) return null;
  web.window.history.replaceState(null, '', '${web.window.location.pathname}#/account');
  return uri;
}
