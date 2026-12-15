const key = process.env.EXPO_PUBLIC_OPENAI_KEY;
fetch("https://api.openai.com/v1/chat/completions", { headers: { Authorization: `Bearer ${key}` } });
export const Tip = () => <Text>Coming soon: weekly plans</Text>;
