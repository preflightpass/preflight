import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key});
  @override
  Widget build(BuildContext context) {
    return ListView(children: [
      ListTile(title: const Text('Privacy Policy'), onTap: () {}),
      ListTile(title: const Text('Delete account'), onTap: () => FirebaseAuth.instance.currentUser?.delete()),
    ]);
  }
}
