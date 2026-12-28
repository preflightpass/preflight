import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

class LoginPage extends StatelessWidget {
  const LoginPage({super.key});
  Future<void> signUp(String email, String password) => FirebaseAuth.instance.createUserWithEmailAndPassword(email: email, password: password);
  @override
  Widget build(BuildContext context) => Column(children: [
        const TextField(obscureText: true),
        ElevatedButton(onPressed: () => GoogleSignIn().signIn(), child: const Text('Continue with Google')),
        ElevatedButton(onPressed: () => SignInWithApple.getAppleIDCredential(scopes: []), child: const Text('Continue with Apple')),
      ]);
}
