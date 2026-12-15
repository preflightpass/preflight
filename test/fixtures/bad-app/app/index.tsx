import * as Location from "expo-location";
import { useEffect } from "react";
export default function Home() {
  useEffect(() => {
    Location.requestForegroundPermissionsAsync().then(() => loadNearby());
  }, []);
  return <View />;
}
