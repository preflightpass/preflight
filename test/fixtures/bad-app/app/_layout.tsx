import { Redirect, Stack } from "expo-router";
export default function Root() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/login" />;
  return <Stack />;
}
