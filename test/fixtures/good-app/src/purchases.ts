import Purchases from "react-native-purchases";
Purchases.configure({ apiKey: Platform.OS === "ios" ? "appl_AbCdEfGhIjKlMnOp" : "goog_AbCdEfGhIjKlMnOp" });
