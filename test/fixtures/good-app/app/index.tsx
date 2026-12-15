import { useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
export default function Home() {
  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") { setNote("Camera is off. You can add items by name instead."); return; }
    await ImagePicker.launchCameraAsync();
  };
  return <Button title="Take photo" onPress={takePhoto} />;
}
