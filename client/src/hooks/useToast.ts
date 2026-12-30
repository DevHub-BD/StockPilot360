"use client";

import { useState } from "react";

export function useToast() {
  const [message, setMessage] = useState("");
  return {
    message,
    toast: (text: string) => setMessage(text),
    clear: () => setMessage(""),
  };
}
