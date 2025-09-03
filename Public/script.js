// public/script.js

document.addEventListener("DOMContentLoaded", () => {
    // --- Element Selections ---
    const tweetsContainer = document.getElementById("tweets-container");
    const accountsList = document.getElementById("accounts-list");
    const addAccountForm = document.getElementById("add-account-form");
    const handleInput = document.getElementById("handle-input");
    const formMessage = document.getElementById("form-message");
    const modal = document.getElementById("qr-modal");
    const modalCloseButton = document.getElementById("modal-close-button");
    const modalQrImage = document.getElementById("modal-qr-image");

    // --- Core Functions ---

    /**
     * Fetches the list of tracked accounts and displays them in the sidebar.
     */
    const fetchAndRenderAccounts = async () => {
        try {
            const response = await fetch("/api/accounts");
            const accounts = await response.json();
            accountsList.innerHTML = ""; // Clear current list
            if (accounts.length > 0) {
                accounts.forEach(acc => {
                    const li = document.createElement("li");
                    li.textContent = `@${acc.handle}`;
                    accountsList.appendChild(li);
                });
            } else {
                accountsList.innerHTML = "<li>No accounts added yet.</li>";
            }
        } catch (error) {
            console.error("Failed to fetch accounts:", error);
            accountsList.innerHTML = "<li>Error loading accounts.</li>";
        }
    };

    /**
     * Creates the HTML for a single tweet card with interactive buttons.
     */
    const createTweetCard = (tweet) => {
        const date = new Date(tweet.created_at).toLocaleString();
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweet.text)}&url=${encodeURIComponent(tweet.url)}`;
        
        return `
            <div class="tweet-card">
                <div class="tweet-header">
                    <span class="tweet-author"><a href="https://x.com/${tweet.author}" target="_blank">@${tweet.author}</a></span>
                    <span class="tweet-date">${date}</span>
                </div>
                <p class="tweet-text">${tweet.text}</p>
                <div class="tweet-actions">
                    <a href="${twitterIntentUrl}" target="_blank">Share</a>
                    <button class="show-qr-button" data-url="${tweet.url}">Show QR Code</button>
                </div>
            </div>
        `;
    };

    /**
     * Fetches tweets from the API and renders them on the page.
     */
    const fetchAndRenderTweets = async () => {
        try {
            tweetsContainer.innerHTML = '<div class="loader"></div>'; // Show loader while fetching
            const response = await fetch("/api/tweets");
            const tweets = await response.json();
            tweetsContainer.innerHTML = ""; // Clear loader
            if (tweets.length === 0) {
                tweetsContainer.innerHTML = "<p>No tweets to display. Add a Twitter account to get started!</p>";
                return;
            }
            const tweetsHtml = tweets.map(createTweetCard).join("");
            tweetsContainer.innerHTML = tweetsHtml;
        } catch (error) {
            console.error("Failed to fetch tweets:", error);
            tweetsContainer.innerHTML = "<p>Error: Could not load tweets.</p>";
        }
    };

    // --- Event Listeners ---

    /**
     * Handles the form submission for adding a new Twitter account.
     */
    addAccountForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const handle = handleInput.value.trim();
        if (!handle) return;
        
        formMessage.textContent = 'Adding...';
        try {
            const response = await fetch("/api/accounts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ handle }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);

            formMessage.textContent = `Added @${handle}! Refreshing...`;
            formMessage.style.color = 'green';
            handleInput.value = "";
            fetchAndRenderAccounts(); // Update account list
            fetchAndRenderTweets();   // Refresh the tweet feed
        } catch (error) {
            formMessage.textContent = error.message;
            formMessage.style.color = 'red';
        }
        setTimeout(() => (formMessage.textContent = ''), 3000);
    });

    /**
     * Handles clicks within the tweets container for showing the QR code.
     * This uses event delegation for better performance.
     */
    tweetsContainer.addEventListener('click', (e) => {
        if (e.target.classList.contains('show-qr-button')) {
            const tweetUrl = e.target.dataset.url;
            const qrApiUrl = `/api/qr?url=${encodeURIComponent(tweetUrl)}`;
            modalQrImage.src = qrApiUrl;
            modal.classList.add('visible');
        }
    });
    
    /**
     * Handles closing the modal.
     */
    const closeModal = () => {
        modal.classList.remove('visible');
        modalQrImage.src = ""; // Clear image to prevent showing old QR
    };

    modalCloseButton.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        // Close modal if the overlay (background) is clicked
        if (e.target === modal) {
            closeModal();
        }
    });

    // --- Initial Load ---
    const initialLoad = () => {
        fetchAndRenderAccounts();
        fetchAndRenderTweets();
    };

    initialLoad();
});