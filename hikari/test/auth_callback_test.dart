import 'package:flutter_test/flutter_test.dart';
import 'package:hikari/features/community/auth_callback.dart';

void main() {
  test('distinguishes Supabase fragments from Flutter routes', () {
    expect(isAuthCallback(Uri.parse('https://example.test/#access_token=abc&refresh_token=def&type=signup')), isTrue);
    expect(isAuthCallback(Uri.parse('https://example.test/#error=access_denied&error_code=otp_expired')), isTrue);
    expect(isAuthCallback(Uri.parse('https://example.test/#/account')), isFalse);
    expect(isAuthCallback(Uri.parse('https://example.test/#/catalog?error=foo')), isFalse);
    expect(isAuthCallback(Uri.parse('https://example.test/')), isFalse);
  });
}
