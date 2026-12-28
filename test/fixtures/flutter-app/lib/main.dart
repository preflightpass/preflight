import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:purchases_flutter/purchases_flutter.dart';
import 'dart:io' show Platform;

const apiBase = kDebugMode ? 'http://localhost:8080' : 'https://api.tidylist.app';

Future<void> main() async {
  await Purchases.configure(PurchasesConfiguration(Platform.isIOS ? 'appl_AbCdEfGhIjKlMnOp' : 'goog_AbCdEfGhIjKlMnOp'));
  runApp(const TidyListApp());
}

class TidyListApp extends StatelessWidget {
  const TidyListApp({super.key});
  @override
  Widget build(BuildContext context) => const MaterialApp(home: ListScreen());
}

class ListScreen extends StatelessWidget {
  const ListScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(body: ListView(children: const [Text('Milk'), Text('Bread')]));
}
