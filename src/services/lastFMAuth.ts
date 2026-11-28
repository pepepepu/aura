const API_KEY = import.meta.env.VITE_LASTFM_API_KEY;
const CALLBACK_URI = import.meta.env.VITE_LASTFM_CALLBACK_URI;

export const handleLastfmLogin = () => {
  const authUrl = `https://www.last.fm/api/auth/?api_key=${API_KEY}&cb=${encodeURIComponent(
    CALLBACK_URI
  )}`;
  window.location.href = authUrl;
};

/**
 * Troca o token do callback por uma session key.
 * A assinatura com o shared secret é feita na função serverless /api/lastfm-session,
 * então o segredo nunca chega ao navegador.
 */
export const getSessionKey = async (token: string) => {
  try {
    const response = await fetch("/api/lastfm-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const data = await response.json();

    if (!response.ok) {
      console.error("Last.fm getSession Error:", data.error);
      throw new Error(data.error);
    }

    window.localStorage.setItem("lastfm_session_key", data.key);
    window.localStorage.setItem("lastfm_username", data.name);

    return data.key as string;
  } catch (error) {
    console.error("Falha ao obter a chave de sessão do Last.fm", error);
    throw error;
  }
};
