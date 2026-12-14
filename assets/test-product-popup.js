(() => { 
    // This will prevent duplicate event listeners if shopify reloads a section
    if (window.testProductPopupInitialized) return;
    window.testProductPopupInitialized = true;

    // Get shopify root url
    // const rootUrl = window.Shopify?.routes?.root || "/";

    console.log(rootUrl);

    const requests = new WeakMap();

    // Use this var for open and closing modal
    let lastFocusedElement = null;

    // Get all modal elements for products
    const getModalElements = (modal) => ({
        dialog: modal.querySelector('.test-product-popup__content'),
        loading: modal.querySelector('.test-product-popup__loading'),
        error: modal.querySelector('.test-product-popup__error'),
        product: modal.querySelector('.test-product-popup__details'),
        image: modal.querySelector('.test-product-popup__image'),
        title: modal.querySelector('.test-product-popup__heading'),
        price: modal.querySelector('.test-product-popup__price'),
        description: modal.querySelector('.test-product-popup__description'),
        color: modal.querySelector('.test-product-popup__color'),
        size: modal.querySelector('.test-product-popup__size'),
        addtocart: modal.querySelector('.test-product-popup__addtocart'),
    });

    // Show modal function
    const showModal = (modal) => {
        lastFocusedElement = document.activeElement;

        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('is-open');

        const closeButton = modal.querySelector('.test-product-popup__close');
        closeButton?.focus();
    };

    // Close modal function
    const closeModal = (modal) => {
        const request = requests.get(modal);

        if (request) {
            request.abort();
            requests.delete();
        }

        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('is-open');

        if (lastFocusedElement?.isConnected) {
            lastFocusedElement.focus();
        }
    };

    // Get product image URL
    const getImageUrl = (image) => {
        if (!image) return "";

        if (typeof image === "string") {
            return image;
        }

        return image.src || "";
    };

    // Get price with currency
    const formattedPrice = (price, currency = shopCurrency) => {
        return new Intl.NumberFormat(
            document.documentElement.lang || 'en',
            {
                style: 'currency',
                currency: currency
            }
        ).format(price);
    }

    // Get short description of product description
    const getShortDescription = (description) => {
        // return if no description
        if (!description) return "";

        // Create temporary elmenent and convert html into plain text
        const temporaryElement = document.createElement('div');

        temporaryElement.innerHTML = description;

        // Extract text and remove unnecessary spaces
        const text = (temporaryElement.textContent || '').replace(/\s+/g, " ").trim();

        // Converts the descrition into an array of words
        const words = text.split(" ").filter(Boolean);

        // Return the full description if it's below or equal to 15 word
        if (words.length <= 15) {
            return text;
        }

        // Return the first 15 words
        return `${words.slice(0,15).join(" ")}...`;
    };

    // Check if option is color or colour
    const isColorOption = (name) => {
        return /^(color|colour)$/i.test(name.trim());
    };

    // Find the variant of a product
    const getSelectedVariant = (product, selections) => {
        return product.variants.find((variant) => {
            return variant.options.every((value, index) => {
                return value === selections[index];
            });
        });
    }

    // Get variant of product image
    const getVariantImage = (variant, product) => {
        return (
            getImageUrl(variant.featured_image) ||
            getImageUrl(variant.featuredImage) ||
            getImageUrl(product.featured_image) ||
            getImageUrl(product.images?.[0])
        );
    }
    
    // Update modal after an option is change
    const updateProductDisplay = (product, modal, selections) => {
        const productElements = getModalElements(modal);

        // find matching variant
        const variant = getSelectedVariant(product, selections);

        // no matching variant exist
        if (!variant) {
            productElements.addtocart.disabled = true;

            return;
        }

        // update the displayed price
        // Update modal product price
        const price = product.price / 100;
        productElements.price.textContent = formattedPrice(price) || "";

        // Update the image
        const imageUrl = getVariantImage(variant, product);

        if (imageUrl) {
            productElements.image.src = imageUrl;
            productElements.image.alt = product.title || "";
        }

        if (variant.available) {
            productElements.addtocart.disabled = false;
        } else {
            productElements.addtocart.disabled = true;
        }

        // Store data id for checkout
        productElements.addtocart.dataset.variantId = variant.id;
    };

    // Check whether a particular option value has an available combination with the currently selected values of other options.
    const hasAvailableCombination = (
        product,
        optionIndex,
        optionValue,
        selections
    ) => {

        return product.variants.some((variant) => {

            // Ignore variants that are sold out.
            if (!variant.available) return false;

            return variant.options.every((value, index) => {

                // Check the option value currently being considered.
                if (index === optionIndex) {

                    return value === optionValue;

                }

                // Other options must match the current selections.
                return value === selections[index];

            });

        });

    };

    // convert color names to css value
    const getSwatchColor = (value) => {
        const colorMap = {
            black: '#000',
            white: '#fff',
            red: '#ff0000',
            blue: '#0000ff',
            green: '#008000',
            yellow: '#ffff00',
            orange: '#ffa500',
            pink: '#ffc0cb',
            purple: '#800080',
            gray: '#808080',
            grey: '#808080',
            brown: '#8b4513',
            beige: '#f5f5dc',
            navy: '#000080',
            cream: '#fffdd0',
            ivory: '#fffff0',
            gold: '#d4af37',
            silver: '#c0c0c0'
        };

        const normalizedValue = value.trim().toLowerCase();

        // Use the mapped color if it exist
        if (colorMap[normalizedValue]) {
            return colorMap[normalizedValue];
        }

        // CSS color and hex value
        if (CSS.supports('color', value)) {
            return value;
        }

        // fallback for custom color name without a mapping
        return '#000';
    };

    // Render color and size option
    const renderVariantOptions = (product, modal) => {
        const productElements = getModalElements(modal);

        // Store the selected value for each product option.
        const selections = [];

        // Start with the first available variant.
        const initialVariant =
            product.variants.find((variant) => variant.available) ||
            product.variants[0];

        product.options.forEach((optionName, index) => {
            selections[index] = initialVariant?.options[index] || "";
        });

        // Clear previously generated controls.
        productElements.color.replaceChildren();
        productElements.size.replaceChildren();

        // Generate a control for each product option.
        product.options.forEach((optionName, optionIndex) => {
            const normalizedName = optionName.name.trim().toLowerCase();

            const isColor = ["color", "colour"].includes(normalizedName);
            const isSize = normalizedName === "size";

            // Get unique values for this option.
            const values = [
            ...new Set(
                product.variants.map(
                (variant) => variant.options[optionIndex]
                )
            )
            ];

            // Create the option wrapper.
            const wrapper = document.createElement("div");
            wrapper.className = "test-product-popup__option";
            wrapper.dataset.optionIndex = optionIndex;

            const label = document.createElement("label");
            label.className = "test-product-popup__option-label";
            label.textContent = optionName.name;

            wrapper.appendChild(label);

            /*
            * COLOR SWATCHES
            */
            if (isColor) {
                const swatches = document.createElement("div");
                swatches.className = "test-product-popup__swatches";

                values.forEach((value) => {
                    const button = document.createElement("button");

                    button.type = "button";
                    button.className = "test-product-popup__swatch";
                    button.dataset.optionIndex = optionIndex;
                    button.dataset.optionValue = value;
                    button.setAttribute("aria-label", value);
                    button.setAttribute("aria-pressed", "false");
                    button.title = value;

                    const color = document.createElement("span");
                    color.className = "test-product-popup__color-swatch";
                    color.style.backgroundColor = getSwatchColor(value);
                    button.appendChild(color);
                    const colorText = document.createElement("span");
                    colorText.textContent = value;
                    button.appendChild(colorText);

                    // Update selected color.
                    button.addEventListener("click", () => {
                        selections[optionIndex] = value;
                        updateVariantControls(product, modal, selections);
                    });

                    swatches.appendChild(button);
                });

                wrapper.appendChild(swatches);
                productElements.color.appendChild(wrapper);

            } else if (isSize) {

                /*
                * SIZE DROPDOWN
                */
                const select = document.createElement("select");

                select.className = "test-product-popup__size-select";
                select.dataset.optionIndex = optionIndex;
                select.hidden = true;

                // Add placeholder
                const listPlaceholder = document.createElement("div");
                listPlaceholder.className = "test-product-popup__size-placeholder";
                listPlaceholder.textContent = "Choose your size";

                // Create custom list for designing the select
                const selectList = document.createElement("ul");
                selectList.hidden = true;

                selections[optionIndex] = "";

                values.forEach((value) => {
                    const option = document.createElement("option");

                    option.value = value;
                    option.textContent = value;

                    select.appendChild(option);

                    // List item for the custom list
                    const listItem = document.createElement("li");

                    listItem.className = "test-product-popup__size-item";

                    // Create the button
                    const button = document.createElement("button");

                    button.type = "button";
                    button.className = "test-product-popup__size-button";
                    button.textContent = value;

                    button.dataset.optionIndex = optionIndex;
                    button.dataset.optionValue = value;

                    button.setAttribute("aria-pressed", "false");

                    // Sync the list item and select
                    button.addEventListener("click", () => {
                        selections[optionIndex] = value;

                        // Sync the hidden select
                        select.value = value;

                        // Add it as a placeholder
                        listPlaceholder.textContent = value;

                        listPlaceholder.classList.remove('is-open');
                        selectList.hidden = true;

                        updateVariantControls(product, modal, selections);
                    });

                    listItem.appendChild(button);
                    selectList.appendChild(listItem);
                });

                // Toggle dropdown when clicking placeholder
                listPlaceholder.addEventListener("click", () => {
                    listPlaceholder.classList.toggle('is-open');
                    selectList.toggleAttribute('hidden');
                });

                wrapper.appendChild(select);
                wrapper.appendChild(listPlaceholder);
                wrapper.appendChild(selectList);

                productElements.size.appendChild(wrapper);
            }

            // Update initial selected options and product details.
            updateVariantControls(product, modal, selections);
        });

    };


    // Update swatches and dropdowns after a selection changes.
    const updateVariantControls = (product, modal, selections) => {
        const productElements = getModalElements(modal);

        // Combine all option containers.
        const optionContainers = [
            ...productElements.color.querySelectorAll(".test-product-popup__option"),
            ...productElements.size.querySelectorAll(".test-product-popup__option")
        ];

        product.options.forEach((optionName, optionIndex) => {
            const wrapper = optionContainers.find((item) => {
                return Number(item.dataset.optionIndex) === optionIndex;
            });

            if (!wrapper) return;

            // Update color swatches.
            const swatches = wrapper.querySelectorAll("[data-option-value]");

            swatches.forEach((button) => {
                const value = button.dataset.optionValue;

                const available = hasAvailableCombination(
                    product,
                    optionIndex,
                    value,
                    selections
                );

                // button.disabled = !available;

                button.addEventListener('click', () => {
                    
                    // Remove is-selected from other buttons in the same option group
                    button.parentElement.querySelectorAll('button').forEach(btn => {
                        btn.classList.remove('is-selected');
                    });

                    // Add is-selected to the clicked button
                    button.classList.add('is-selected');

                    selections[optionIndex] = value;
                });

                button.setAttribute(
                    "aria-pressed",
                    String(selections[optionIndex] === value)
                );
            });

            // Update size and other dropdowns.
            const select = wrapper.querySelector("select");

            if (select) {
                [...select.options].forEach((option) => {
                    option.disabled = !hasAvailableCombination(
                    product,
                    optionIndex,
                    option.value,
                    selections
                    );
            });

                select.value = selections[optionIndex];
            }
        });

        // Update the selected variant, price, image, and availability.
        updateProductDisplay(product, modal, selections);
    };

    // Fetch product information from shopify product json
    const loadProduct = async (handle, modal) => {
        const productElements = getModalElements(modal);

        const previousRequest = requests.get(modal);

        previousRequest?.abort();

        const controller = new AbortController();

        requests.set(modal, controller);

        // Show loading state
        productElements.loading.hidden = false;
        productElements.error.hidden = true;
        productElements.product.hidden = true;
        productElements.addtocart.disabled = true;
    
        try {
            const response = await fetch(
                `${rootUrl}products/${handle}.js`,
                {
                    signal: controller.signal,
                    headers: {
                        Accept: "application/json"
                    }
                }
            );

            if (!response.ok) {
                throw new Error('Product could not be loaded.');
            }

            const product = await response.json();

            if (requests.get(modal) !== controller) return;

            // Update modal product title
            productElements.title.textContent = product.title || "";

            // Update modal product price
            const price = product.price / 100;
            productElements.price.textContent = formattedPrice(price) || "";

            // Update modal product description
            productElements.description.textContent = getShortDescription(product.description);

            const initialImage = getImageUrl(product.featured_image) || getImageUrl(product.images?.[0]);

            if (initialImage) {
                productElements.image.src = initialImage;
                productElements.image.alt = product.title || "";
            }

            // Hide loading and display product
            productElements.loading.hidden = true;
            productElements.product.hidden = false;

            // Stop if the product has no variants
            if (!product.variants?.length) {
                productElements.error.textContent = "No variants available.";

                productElements.addtocart.disabled = true;

                return
            }

            // Generate color and size
            renderVariantOptions(product, modal);

            // Store the product handle on the modal
            modal.dataset.productHandle = handle;
        } catch(error) {
            // Ignore intentional request cancellation
            if (error.name === "AbortError") return;

            // Show error message
            productElements.loading.hidden = true;
            productElements.product.hidden = true;
            productElements.error.hidden = false;

            console.error('Product error', error);
        } finally {
            if (requests.get(modal) === controller) {
                requests.delete(modal);
            }
        }
    };

    // Open modal when clicking the + button
    document.addEventListener('click', (event) => {
        const trigger = event.target.closest('.test-products__item-popup-open');

        if (!trigger) return;

        const modalId = trigger.dataset.modalId;
        const handle = trigger.dataset.productHandle;
        const modal = document.getElementById('test-product-popup-' + modalId);

        showModal(modal);
        loadProduct(handle, modal);
    });

    // Close modal when clicking the overlays and close button
    document.addEventListener('click', (event) => {
        const closeButton = event.target.closest('[data-test-product-popup-close]');

        if (!closeButton) return;
    
        const modal = closeButton.closest('[data-test-product-popup-modal]');

        if (modal) {
            closeModal(modal);
        }
    });

    // Add to cart the selected product
    const addToCheckout = async (modal) => {
        const productElements = getModalElements(modal);
        const url = `${window.Shopify.routes.root}cart/add.js`;

        // Get the selected Product variant id
        const variantId = productElements.addtocart.dataset.variantId;

        // Stop if there are no variant selected
        if (!variantId || productElements.addtocart.disabled) return;

        // Disabled the button while the request is processing
        productElements.addtocart.disabled = true;

        productElements.addtocart.querySelector('span').textContent = "Adding...";

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json"
                },
                body: JSON.stringify({
                    items: [
                        {
                            id: Number(variantId),
                            quantity: 1
                        }
                    ]
                })
            });

            // Check whether successfully added the item
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));

                throw new Error(
                    errorData.description || "Unable to add this product to the cart."
                );
            }

            window.location.href = `${rootUrl}checkout`;
        } catch (error) {
            // Display error if it failes
            productElements.error.textContent = error.message;

            // Re enable add to cart button
            productElements.addtocart.disabled = false;
            productElements.addtocart.querySelector('span').textContent = "Add to cart";
        }
    };

    // Add to cart button
    document.addEventListener("click", (event) => {
        const addtocart = event.target.closest('.test-product-popup__addtocart');

        if (!addtocart) return;

        // Find the modal containing the button
        const modal = addtocart.closest(".test-product-popup");

        if (modal) {
            addToCheckout(modal);
        }
    });
})();