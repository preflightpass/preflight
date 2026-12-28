import 'package:flutter/material.dart';
import 'package:purchases_flutter/purchases_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

class PaywallScreen extends StatelessWidget {
  const PaywallScreen({super.key, required this.package});
  final Package package;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(leading: IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.of(context).pop())),
      body: Column(children: [
        const Text('TidyList Pro: shared lists for the whole family'),
        Text('${package.storeProduct.priceString} per month, renews monthly'),
        ElevatedButton(onPressed: () => Purchases.purchasePackage(package), child: const Text('Subscribe')),
        TextButton(onPressed: () => Purchases.restorePurchases(), child: const Text('Restore Purchases')),
        TextButton(onPressed: () => launchUrl(Uri.parse('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/')), child: const Text('Terms of Use')),
        TextButton(onPressed: () => launchUrl(Uri.parse('https://tidylist.app/privacy')), child: const Text('Privacy Policy')),
      ]),
    );
  }
}
