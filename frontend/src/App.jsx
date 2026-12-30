import { useCallback, useEffect, useMemo, useState } from "react";
import { useMsal } from "@azure/msal-react";
import { loginRequest } from "./authConfig";
import ChatComposer from "./components/ChatComposer/ChatComposer";
import ChatConversation from "./components/ChatConversation/ChatConversation";
import ChatSidebar from "./components/ChatSidebar/ChatSidebar";
import CompareTray from "./components/CompareTray/CompareTray";
import ComparisonsView from "./components/ComparisonsView/ComparisonsView";
import ExploreView from "./components/ExploreView/ExploreView";
import FavouritesView from "./components/FavouritesView/FavouritesView";
import PriceCompareView from "./components/PriceCompareView/PriceCompareView";
import PurchasesView from "./components/PurchasesView/PurchasesView";
import SuppliersView from "./components/SuppliersView/SuppliersView";
import { fetchChatDetail, fetchChats, postChatMessage } from "./services/chatApi";
import {
  compareProducts,
  deleteComparison,
  fetchComparisons,
} from "./services/compareApi";
import {
  fetchExistingProducts,
  fetchExploreCatalog,
  fetchPriceCompareSummary,
  searchExploreLive,
} from "./services/exploreApi";
import {
  addFavourite,
  fetchFavourites,
  removeFavourite,
} from "./services/favouritesApi";
import {
  deletePurchase,
  fetchDraftOrders,
  fetchPurchasePdfBlobUrl,
  fetchPurchases,
  fetchSimilarPurchases,
  saveDraftOrder,
  uploadInvoicePdf,
} from "./services/purchasesApi";
import { loadChats, saveChats } from "./services/chatStorage";
import "./App.css";

function getProductKey(product) {
  return `${product?.name || "item"}::${product?.supplier || ""}`;
}

const workspaceSections = [
  { id: "Explore", label: "Product Intelligence" },
  { id: "Comparisons", label: "Product Comparison" },
  { id: "Suppliers", label: "Supplier Discovery" },
  { id: "Favourites", label: "Favourites" },
  { id: "Purchases", label: "Procurement Spend" },
];

const sectionTitles = {
  Chat: "MedProcure Copilot",
  Explore: "Product Intelligence",
  Comparisons: "Product Comparison",
  Suppliers: "Supplier Discovery",
  Favourites: "Favourites",
  Purchases: "Procurement Spend",
};

function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
}

const NEW_CHAT_QUEUE_KEY = "__new_chat__";

function makeChatTitle(message) {
  const title = message.trim().replace(/\s+/g, " ");
  return title.length > 42 ? `${title.slice(0, 39)}...` : title;
}

export default function App() {
  const { instance, accounts } = useMsal();
  const account = instance.getActiveAccount() || accounts[0];
  const userEmail = (
    account?.idTokenClaims?.preferred_username ||
    account?.username ||
    ""
  )
    .trim()
    .toLowerCase();
  const [activeSection, setActiveSection] = useState("Explore");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [accountExpanded, setAccountExpanded] = useState(false);
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyLoadFailed, setHistoryLoadFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [compareQueues, setCompareQueues] = useState({});
  const [activeComparison, setActiveComparison] = useState(null);
  const [comparisons, setComparisons] = useState([]);
  const [loadingComparisons, setLoadingComparisons] = useState(false);
  const [comparisonsLoaded, setComparisonsLoaded] = useState(false);
  const [favourites, setFavourites] = useState([]);
  const [loadingFavourites, setLoadingFavourites] = useState(false);
  const [favouritesLoaded, setFavouritesLoaded] = useState(false);
  const [purchases, setPurchases] = useState([]);
  const [draftOrders, setDraftOrders] = useState([]);
  const [loadingPurchases, setLoadingPurchases] = useState(false);
  const [purchasesLoaded, setPurchasesLoaded] = useState(false);
  const [exploreCategoryMap, setExploreCategoryMap] = useState({});
  const [loadingExploreCategory, setLoadingExploreCategory] = useState("");
  const [exploreError, setExploreError] = useState("");
  const [existingProducts, setExistingProducts] = useState([]);
  const [loadingExistingExplore, setLoadingExistingExplore] = useState(false);
  const [existingLoaded, setExistingLoaded] = useState(false);
  const [existingExploreError, setExistingExploreError] = useState("");
  const [liveSearchPool, setLiveSearchPool] = useState([]);
  const [priceCompareTarget, setPriceCompareTarget] = useState(null);
  const [chatPrefill, setChatPrefill] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [uploadingInvoice, setUploadingInvoice] = useState(false);
  const [compareError, setCompareError] = useState("");
  const [favouriteError, setFavouriteError] = useState("");
  const [purchaseError, setPurchaseError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  const catalogPool = useMemo(() => {
    const pool = [...existingProducts, ...liveSearchPool];
    Object.values(exploreCategoryMap).forEach((shelf) => {
      if (Array.isArray(shelf?.products)) pool.push(...shelf.products);
    });
    favourites.forEach((fav) => {
      if (fav?.product) pool.push(fav.product);
    });
    comparisons.forEach((cmp) => {
      if (Array.isArray(cmp?.items)) pool.push(...cmp.items);
    });
    chats.forEach((chat) => {
      (chat?.messages || []).forEach((msg) => {
        if (Array.isArray(msg?.cards)) pool.push(...msg.cards);
      });
    });
    return pool;
  }, [existingProducts, liveSearchPool, exploreCategoryMap, favourites, comparisons, chats]);

  useEffect(() => {
    if (!uploadSuccess) return;
    const timerId = window.setTimeout(() => setUploadSuccess(""), 4000);
    return () => window.clearTimeout(timerId);
  }, [uploadSuccess]);

  useEffect(() => {
    if (!uploadingInvoice && !comparing && !sending) return;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue =
        "A process is currently running. Refreshing or leaving will lose your progress.";
      return event.returnValue;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [uploadingInvoice, comparing, sending]);

  const handleExploreCategory = async (categoryName, { refresh = false } = {}) => {
    if (!userEmail || !categoryName) return;
    if (!refresh && exploreCategoryMap[categoryName]) {
      return;
    }
    setLoadingExploreCategory(categoryName);
    setExploreError("");
    try {
      const rows = await fetchExploreCatalog(userEmail, {
        category: categoryName,
        refresh,
      });
      const shelf = rows[0];
      if (shelf) {
        setExploreCategoryMap((prev) => ({
          ...prev,
          [categoryName]: shelf,
        }));
      }
    } catch (err) {
      setExploreError(
        err instanceof Error ? err.message : "Could not load category products."
      );
    } finally {
      setLoadingExploreCategory("");
    }
  };

  const handleSelectExistingTab = () => {
    if (!userEmail || existingLoaded || loadingExistingExplore) return;
    setLoadingExistingExplore(true);
    setExistingExploreError("");
    fetchExistingProducts(userEmail)
      .then((items) => {
        setExistingProducts(items);
        setExistingLoaded(true);
      })
      .catch((err) => {
        setExistingLoaded(true);
        setExistingExploreError(
          err instanceof Error
            ? err.message
            : "Could not load existing products."
        );
      })
      .finally(() => setLoadingExistingExplore(false));
  };

  const handleLiveExploreSearch = useCallback(async (query) => {
    const items = await searchExploreLive(query, userEmail);
    if (Array.isArray(items) && items.length > 0) {
      setLiveSearchPool((prev) => [...items, ...prev].slice(0, 80));
    }
    return items;
  }, [userEmail]);

  const handleOpenProductInChat = (product) => {
    const name = (product?.name || "this medical product").trim();
    const supplierPart = product?.supplier ? ` (listed on ${product.supplier})` : "";
    const prompt = `Compare prices, specifications, and verified Indian suppliers for "${name}"${supplierPart}`;
    setActiveChatId(null);
    setActiveSection("Chat");
    setChatPrefill({ id: Date.now(), text: prompt });
  };

  useEffect(() => {
    setComparisonsLoaded(false);
    setFavouritesLoaded(false);
    setPurchasesLoaded(false);
    setExistingLoaded(false);
  }, [userEmail]);

  useEffect(() => {
    if (activeSection !== "Comparisons" || !userEmail || comparisonsLoaded || loadingComparisons) {
      return;
    }
    setLoadingComparisons(true);
    fetchComparisons(userEmail)
      .then((rows) => {
        setComparisons(rows);
        setComparisonsLoaded(true);
      })
      .catch((err) => {
        console.warn("Could not load saved comparisons:", err);
        setCompareError("Could not load your saved comparisons.");
      })
      .finally(() => setLoadingComparisons(false));
  }, [activeSection, userEmail, comparisonsLoaded, loadingComparisons]);

  useEffect(() => {
    if (activeSection !== "Favourites" || !userEmail || favouritesLoaded || loadingFavourites) {
      return;
    }
    setLoadingFavourites(true);
    fetchFavourites(userEmail)
      .then((rows) => {
        setFavourites(rows);
        setFavouritesLoaded(true);
      })
      .catch((err) => {
        console.warn("Could not load saved favourites:", err);
        setFavouriteError("Could not load your saved favourites.");
      })
      .finally(() => setLoadingFavourites(false));
  }, [activeSection, userEmail, favouritesLoaded, loadingFavourites]);

  useEffect(() => {
    if (
      (activeSection !== "Purchases" && activeSection !== "Suppliers") ||
      !userEmail ||
      purchasesLoaded ||
      loadingPurchases
    ) {
      return;
    }
    setLoadingPurchases(true);
    Promise.all([fetchPurchases(userEmail), fetchDraftOrders(userEmail)])
      .then(([purchaseRows, draftRows]) => {
        setPurchases(purchaseRows);
        setDraftOrders(draftRows);
        setPurchasesLoaded(true);
      })
      .catch((err) => {
        console.warn("Could not load saved purchases:", err);
        setPurchaseError("Could not load your saved purchases.");
      })
      .finally(() => setLoadingPurchases(false));
  }, [activeSection, userEmail, purchasesLoaded, loadingPurchases]);

  useEffect(() => {
    if (!uploadingInvoice && !comparing && !sending) return;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue =
        "A process is currently running. Refreshing or leaving will lose your progress.";
      return event.returnValue;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [uploadingInvoice, comparing, sending]);

  useEffect(() => {
    if (!userEmail) return;
    let localChats = [];
    try {
      localChats = loadChats(userEmail);
      setChats(localChats);
    } catch (error) {
      console.error("Could not load saved chat history:", error);
      setHistoryLoadFailed(true);
      setStorageError("Saved chat history could not be loaded in this browser.");
    } finally {
      setHistoryReady(true);
    }

    fetchChats(userEmail)
      .then((remoteSessions) => {
        setChats((prev) => {
          const bySession = new Map(prev.map((c) => [c.sessionId || c.id, c]));
          remoteSessions.forEach((s) => {
            if (!bySession.has(s.id)) {
              bySession.set(s.id, {
                id: s.id,
                sessionId: s.id,
                title: s.title,
                messages: [],
                updatedAt: s.updated_at,
              });
            }
          });
          return Array.from(bySession.values()).sort(
            (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
          );
        });
      })
      .catch((err) => console.warn("Could not load remote chats:", err));
  }, [userEmail]);

  useEffect(() => {
    if (!historyReady || historyLoadFailed || !userEmail) return;
    try {
      saveChats(chats, userEmail);
      setStorageError("");
    } catch (error) {
      console.error("Could not save chat history:", error);
      setStorageError("Chat history could not be saved in this browser.");
    }
  }, [chats, historyLoadFailed, historyReady, userEmail]);

  if (!account) {
    return (
      <main className="auth-container">
        <section className="auth-panel">
          <div className="brand-lockup">
            <span className="copilot-mark" aria-hidden="true">
              <span />
            </span>
            <h1>MedProcure Copilot</h1>
          </div>
          <p>Sign in with your Microsoft account to continue.</p>
          <button
            className="sign-in-button"
            onClick={() => instance.loginRedirect(loginRequest)}
          >
            Sign in
          </button>
        </section>
      </main>
    );
  }

  const displayName = account.name || account.username;
  const firstName = displayName.split(/\s+/)[0];
  const activeChat = chats.find((chat) => chat.id === activeChatId) || null;
  const isChatView = activeSection === "Chat";
  const headerTitle =
    isChatView && activeChat ? activeChat.title : sectionTitles[activeSection];

  const handleSectionSelect = (section) => {
    setPriceCompareTarget(null);
    setActiveSection(section);
  };

  const openPriceCompare = (product) => {
    if (!product) return;
    setPriceCompareTarget({ product });
  };

  const startNewChat = () => {
    setPriceCompareTarget(null);
    setActiveSection("Chat");
    setActiveChatId(null);
    setCompareQueues((queues) => {
      if (!queues[NEW_CHAT_QUEUE_KEY]) return queues;
      const nextQueues = { ...queues };
      delete nextQueues[NEW_CHAT_QUEUE_KEY];
      return nextQueues;
    });
    setRequestError("");
  };

  const openChat = async (chatId) => {
    setPriceCompareTarget(null);
    setActiveSection("Chat");
    setActiveChatId(chatId);
    setRequestError("");
    const target = chats.find((c) => c.id === chatId);
    if (target && target.sessionId && target.messages.length === 0 && userEmail) {
      try {
        const detail = await fetchChatDetail(target.sessionId, userEmail);
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? {
                ...c,
                messages: (detail.messages || []).map((m) => ({
                  id: m.id,
                  role: m.role,
                  content: m.content,
                  cards: m.cards,
                  sources: m.sources,
                  followups: m.followups,
                })),
              }
              : c
          )
        );
      } catch (err) {
        console.warn("Could not load chat messages:", err);
      }
    }
  };

  const sendMessage = async (value) => {
    const message = value.trim();
    if (!message || sending) return;

    setSending(true);
    setRequestError("");

    const chat =
      activeChat || {
        id: createId(),
        sessionId: "",
        title: makeChatTitle(message),
        messages: [],
        updatedAt: new Date().toISOString(),
      };
    const userMessage = {
      id: createId(),
      role: "user",
      content: message,
    };
    const pendingChat = {
      ...chat,
      title: chat.title || makeChatTitle(message),
      messages: [...chat.messages, userMessage],
      updatedAt: new Date().toISOString(),
    };

    setActiveSection("Chat");
    setActiveChatId(chat.id);
    if (!activeChat) {
      setCompareQueues((queues) => {
        const draftQueue = queues[NEW_CHAT_QUEUE_KEY];
        if (!draftQueue) return queues;
        const nextQueues = { ...queues, [chat.id]: draftQueue };
        delete nextQueues[NEW_CHAT_QUEUE_KEY];
        return nextQueues;
      });
    }
    setChats((currentChats) => [
      pendingChat,
      ...currentChats.filter((item) => item.id !== chat.id),
    ]);

    try {
      const response = await postChatMessage(chat.sessionId, message, userEmail);
      const assistantMessage = {
        id: createId(),
        role: "assistant",
        content: response.reply,
        cards: response.cards,
        sources: response.sources,
        followups: response.followups,
      };

      setChats((currentChats) =>
        currentChats.map((item) =>
          item.id === chat.id
            ? {
              ...item,
              sessionId: response.session_id,
              messages: [...item.messages, assistantMessage],
              updatedAt: new Date().toISOString(),
            }
            : item
        )
      );
    } catch (error) {
      console.error("Chat request failed:", error);
      setRequestError(
        error instanceof Error
          ? error.message
          : "The chat request failed. Please try again."
      );
    } finally {
      setSending(false);
    }
  };

  const compareQueueKey = activeChatId || NEW_CHAT_QUEUE_KEY;
  const compareQueue = compareQueues[compareQueueKey] || [];
  const compareKeys = new Set(compareQueue.map((item) => item._key));
  const favouriteKeys = new Set(favourites.map((fav) => fav.product_key));

  const toggleFavouriteItem = async (product) => {
    const key = getProductKey(product);
    setFavouriteError("");
    const snapshot = favourites;
    if (favouriteKeys.has(key)) {
      setFavourites((prev) => prev.filter((f) => f.product_key !== key));
      try {
        await removeFavourite(key, userEmail);
      } catch (err) {
        setFavourites(snapshot);
        setFavouriteError(
          err instanceof Error ? err.message : "Could not remove favourite."
        );
      }
    } else {
      const optimistic = { id: key, user_email: userEmail, product_key: key, product };
      setFavourites((prev) => [optimistic, ...prev]);
      try {
        const saved = await addFavourite(key, product, userEmail);
        setFavourites((prev) => prev.map((f) => (f.product_key === key ? saved : f)));
      } catch (err) {
        setFavourites(snapshot);
        setFavouriteError(
          err instanceof Error ? err.message : "Could not save favourite."
        );
      }
    }
  };

  const toggleCompareItem = (product) => {
    const key = getProductKey(product);
    setCompareError("");
    setCompareQueues((queues) => {
      const queue = queues[compareQueueKey] || [];
      if (queue.some((item) => item._key === key)) {
        return {
          ...queues,
          [compareQueueKey]: queue.filter((item) => item._key !== key),
        };
      }
      if (queue.length >= 4) {
        setCompareError("You can compare up to 4 products at a time.");
        return queues;
      }
      return {
        ...queues,
        [compareQueueKey]: [...queue, { ...product, _key: key }],
      };
    });
  };

  const handleCompareNow = async () => {
    if (compareQueue.length < 2 || comparing) return;
    const queuedItems = compareQueue;
    const sourceQueueKey = compareQueueKey;
    setComparing(true);
    setActiveComparison({ queueKey: sourceQueueKey, items: queuedItems });
    setCompareError("");
    setActiveSection("Comparisons");
    try {
      const saved = await compareProducts(queuedItems, null, userEmail);
      setComparisons((prev) => [saved, ...prev]);
      setCompareQueues((queues) => {
        const nextQueues = { ...queues };
        delete nextQueues[sourceQueueKey];
        return nextQueues;
      });
    } catch (error) {
      setCompareError(
        error instanceof Error ? error.message : "Comparison request failed."
      );
    } finally {
      setComparing(false);
      setActiveComparison(null);
    }
  };

  const handleDeleteComparison = async (comparisonId) => {
    try {
      await deleteComparison(comparisonId, userEmail);
      setComparisons((prev) => prev.filter((c) => c.id !== comparisonId));
    } catch (error) {
      setCompareError(
        error instanceof Error ? error.message : "Could not delete comparison."
      );
    }
  };

  const handleUploadInvoice = async (file) => {
    setUploadingInvoice(true);
    setPurchaseError("");
    setUploadSuccess("");
    try {
      const result = await uploadInvoicePdf(file, userEmail);
      setPurchases((prev) => [...(result.items || []), ...prev]);
      setUploadSuccess(
        `Extracted ${result.items?.length || 0} item(s) from ${result.invoice_number || file.name}.`
      );
    } catch (error) {
      setPurchaseError(
        error instanceof Error ? error.message : "Could not parse invoice PDF."
      );
    } finally {
      setUploadingInvoice(false);
    }
  };

  const handleDeletePurchase = async (purchaseId) => {
    setPurchaseError("");
    try {
      await deletePurchase(purchaseId, userEmail);
      setPurchases((prev) => prev.filter((p) => p.id !== purchaseId));
      setDraftOrders((prev) => prev.filter((d) => d.id !== purchaseId));
    } catch (error) {
      setPurchaseError(
        error instanceof Error ? error.message : "Could not delete purchase."
      );
    }
  };

  const handleTrackBuyClick = async (product) => {
    if (!product?.name) return;
    try {
      const priceVal =
        typeof product.price_inr === "number" && Number.isFinite(product.price_inr)
          ? product.price_inr
          : 0;
      const saved = await saveDraftOrder(
        {
          product_name: product.name,
          supplier: product.supplier || "",
          unit_price_inr: priceVal,
          total_inr: priceVal,
          product_url: product.url || "",
          source_type: "draft_order",
        },
        userEmail
      );
      setDraftOrders((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
    } catch (error) {
      console.warn("Could not save draft order:", error);
    }
  };

  const handleViewPurchasePdf = async (purchaseId) => {
    setPurchaseError("");
    try {
      const blobUrl = await fetchPurchasePdfBlobUrl(purchaseId, userEmail);
      window.open(blobUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (error) {
      setPurchaseError(
        error instanceof Error ? error.message : "Could not open bill PDF."
      );
    }
  };

  const signOut = () =>
    instance.logoutRedirect({
      account,
      postLogoutRedirectUri: window.location.origin,
    });

  return (
    <main className="app-shell">
      <ChatSidebar
        accountName={displayName}
        accountUsername={account.username}
        accountInitials={getInitials(displayName)}
        accountExpanded={accountExpanded}
        onAccountToggle={() => setAccountExpanded((expanded) => !expanded)}
        onSignOut={signOut}
        activeSection={activeSection}
        workspaceSections={workspaceSections}
        onSectionSelect={handleSectionSelect}
        chats={chats}
        activeChatId={activeChatId}
        onChatSelect={openChat}
        onNewChat={startNewChat}
        sidebarOpen={sidebarOpen}
        onSidebarToggle={() => setSidebarOpen((open) => !open)}
      />

      <section className="workspace">
        {priceCompareTarget && (
          <PriceCompareView
            product={priceCompareTarget.product}
            catalogPool={catalogPool}
            onFetchSimilarPurchases={(name) => fetchSimilarPurchases(name, userEmail)}
            onViewPdf={handleViewPurchasePdf}
            onFetchLive={handleLiveExploreSearch}
            onFetchPriceSummary={(payload) => fetchPriceCompareSummary(payload, userEmail)}
            onTrackBuyClick={handleTrackBuyClick}
            onBack={() => setPriceCompareTarget(null)}
          />
        )}

        {activeSection !== "Explore" && !priceCompareTarget && (
          <header className="topbar">
            <div className="topbar-leading">
              <div className="topbar-brand">
                <h1>{headerTitle}</h1>
              </div>
            </div>
          </header>
        )}

        {isChatView && (
          <section
            className="chat-view"
            aria-label="Chat"
            style={priceCompareTarget ? { display: "none" } : undefined}
          >
            <ChatConversation
              chat={activeChat}
              firstName={firstName}
              onFollowup={sendMessage}
              sending={sending}
              requestError={requestError}
              storageError={storageError}
              favouriteKeys={favouriteKeys}
              onToggleFavorite={toggleFavouriteItem}
              compareKeys={compareKeys}
              getProductKey={getProductKey}
              onToggleCompare={toggleCompareItem}
              onSelectProduct={openPriceCompare}
            />
            {compareQueue.length > 0 && (
              <CompareTray
                items={compareQueue}
                comparing={comparing}
                onRemove={toggleCompareItem}
                onClear={() =>
                  setCompareQueues((queues) => {
                    const nextQueues = { ...queues };
                    delete nextQueues[compareQueueKey];
                    return nextQueues;
                  })
                }
                onCompareNow={handleCompareNow}
              />
            )}
            <ChatComposer
              onSend={sendMessage}
              sending={sending}
              prefillRequest={chatPrefill}
            />
          </section>
        )}

        {activeSection === "Explore" && (
          <div
            className="favourites-workspace"
            style={priceCompareTarget ? { display: "none" } : undefined}
          >
            <ExploreView
              categoryDataMap={exploreCategoryMap}
              loadingCategory={loadingExploreCategory}
              exploreError={exploreError}
              existingProducts={existingProducts}
              loadingExisting={loadingExistingExplore}
              existingError={existingExploreError}
              favouriteKeys={favouriteKeys}
              compareKeys={compareKeys}
              getProductKey={getProductKey}
              onExploreCategory={handleExploreCategory}
              onLiveSearch={handleLiveExploreSearch}
              onSelectExistingTab={handleSelectExistingTab}
              onToggleFavourite={toggleFavouriteItem}
              onToggleCompare={toggleCompareItem}
              onSelectProduct={openPriceCompare}
            />
            {compareQueue.length > 0 && (
              <CompareTray
                items={compareQueue}
                comparing={comparing}
                onRemove={toggleCompareItem}
                onClear={() =>
                  setCompareQueues((queues) => {
                    const nextQueues = { ...queues };
                    delete nextQueues[compareQueueKey];
                    return nextQueues;
                  })
                }
                onCompareNow={handleCompareNow}
              />
            )}
          </div>
        )}

        {activeSection === "Comparisons" && (
          <ComparisonsView
            comparisons={comparisons}
            loading={loadingComparisons}
            queuedItems={activeComparison?.items || compareQueue}
            comparing={comparing}
            compareError={compareError}
            favouriteKeys={favouriteKeys}
            getProductKey={getProductKey}
            onToggleFavourite={toggleFavouriteItem}
            onDeleteComparison={handleDeleteComparison}
            onGoToChat={() => setActiveSection("Chat")}
          />
        )}

        {activeSection === "Favourites" && (
          <div
            className="favourites-workspace"
            style={priceCompareTarget ? { display: "none" } : undefined}
          >
            <FavouritesView
              favourites={favourites}
              loading={loadingFavourites}
              favouriteError={favouriteError}
              compareKeys={compareKeys}
              getProductKey={getProductKey}
              onToggleFavourite={toggleFavouriteItem}
              onToggleCompare={toggleCompareItem}
              onSelectProduct={openPriceCompare}
              onGoToChat={() => setActiveSection("Chat")}
            />
            {compareQueue.length > 0 && (
              <CompareTray
                items={compareQueue}
                comparing={comparing}
                onRemove={toggleCompareItem}
                onClear={() =>
                  setCompareQueues((queues) => {
                    const nextQueues = { ...queues };
                    delete nextQueues[compareQueueKey];
                    return nextQueues;
                  })
                }
                onCompareNow={handleCompareNow}
              />
            )}
          </div>
        )}

        {activeSection === "Suppliers" && (
          <SuppliersView
            purchases={purchases}
            loading={loadingPurchases}
            purchaseError={purchaseError}
            onViewPdf={handleViewPurchasePdf}
            onDeletePurchase={handleDeletePurchase}
            onGoToPurchases={() => setActiveSection("Purchases")}
          />
        )}

        {activeSection === "Purchases" && (
          <PurchasesView
            purchases={purchases}
            draftOrders={draftOrders}
            loading={loadingPurchases}
            uploading={uploadingInvoice}
            purchaseError={purchaseError}
            uploadSuccess={uploadSuccess}
            onUploadInvoice={handleUploadInvoice}
            onViewPdf={handleViewPurchasePdf}
            onDeletePurchase={handleDeletePurchase}
            onGoToChat={() => setActiveSection("Chat")}
          />
        )}

        {!isChatView &&
          activeSection !== "Explore" &&
          activeSection !== "Comparisons" &&
          activeSection !== "Suppliers" &&
          activeSection !== "Favourites" &&
          activeSection !== "Purchases" && (
            <section style={{ padding: "32px 28px", color: "#605e5c" }}>
              <h2 style={{ margin: "0 0 6px", color: "#1b1a19" }}>{sectionTitles[activeSection]}</h2>
              <p style={{ margin: 0, fontSize: "14px" }}>
                This section is coming in the next phase. Use <strong>Chat</strong> or{" "}
                <strong>Comparisons</strong> to search and compare products right now.
              </p>
            </section>
          )}
      </section>
    </main>
  );
}
