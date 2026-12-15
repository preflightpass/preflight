import Purchases from "react-native-purchases";
export default function Paywall() { return <View><Text>$2.99/month, renews monthly</Text>
<Link href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Terms of Use</Link><Link href="https://tidylist.app/privacy">Privacy Policy</Link><Button onPress={() => Purchases.restorePurchases()} title="Restore Purchases" /><Button onPress={() => router.back()} title="Not now" /></View>; }
