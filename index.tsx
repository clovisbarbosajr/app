import { GoogleGenAI, Modality, Part } from "@google/genai";

// --- STATE MANAGEMENT ---
const state = {
    mode: 'create', // 'create' or 'edit'
    createFunction: 'free',
    editFunction: 'add-remove',
    images: {
        1: { base64: null as string | null, mimeType: null as string | null },
        2: { base64: null as string | null, mimeType: null as string | null },
    },
    generatedImage: null as string | null,
    isLoading: false,
};

// --- DOM ELEMENT REFERENCES ---
let promptInput: HTMLTextAreaElement, generateBtn: HTMLButtonElement, btnText: HTMLSpanElement, spinner: HTMLDivElement, createFunctionsDiv: HTMLDivElement, editFunctionsDiv: HTMLDivElement, twoImagesSection: HTMLDivElement, dynamicContentDiv: HTMLDivElement, resultPlaceholder: HTMLDivElement, loadingContainer: HTMLDivElement, imageContainer: HTMLDivElement, generatedImageEl: HTMLImageElement, mobileModal: HTMLDivElement, modalImageEl: HTMLImageElement, modeButtons: NodeListOf<HTMLButtonElement>, functionCards: NodeListOf<HTMLElement>, uploadArea: HTMLDivElement;

// --- API INITIALIZATION ---
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// --- UI UPDATE LOGIC ---
function updateUI() {
    // Mode buttons
    modeButtons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === state.mode);
    });

    // Panel visibility
    createFunctionsDiv.style.display = state.mode === 'create' ? 'block' : 'none';
    editFunctionsDiv.style.display = state.mode === 'edit' ? 'block' : 'none';

    if (state.mode === 'edit') {
        const isCompose = state.editFunction === 'compose';
        twoImagesSection.style.display = isCompose ? 'block' : 'none';
        dynamicContentDiv.style.display = isCompose ? 'none' : 'block';
        uploadArea.style.display = isCompose ? 'none' : 'flex';

    } else {
        twoImagesSection.style.display = 'none';
        dynamicContentDiv.style.display = 'none';
        uploadArea.style.display = 'none';
    }
    
    // Loading state for generate button
    spinner.style.display = state.isLoading ? 'block' : 'none';
    btnText.textContent = state.isLoading ? 'Gerando...' : '🚀 Gerar Imagem';
    generateBtn.disabled = state.isLoading;
}

// --- CORE API FUNCTIONS ---

async function generateImage() {
    const prompt = promptInput.value.trim();
    if (!prompt) {
        alert('Por favor, descreva sua ideia no campo de texto.');
        return;
    }

    state.isLoading = true;
    resultPlaceholder.style.display = 'none';
    imageContainer.style.display = 'none';
    loadingContainer.style.display = 'flex';
    updateUI();

    try {
        if (state.mode === 'create') {
            await runCreateMode(prompt);
        } else {
            await runEditMode(prompt);
        }
    } catch (error) {
        console.error('API Error:', error);
        alert('Ocorreu um erro ao gerar a imagem. Por favor, tente novamente.');
        resultPlaceholder.style.display = 'flex';
    } finally {
        state.isLoading = false;
        loadingContainer.style.display = 'none';
        updateUI();
    }
}

async function runCreateMode(prompt: string) {
    let finalPrompt = prompt;
    const config: { numberOfImages: number; aspectRatio?: '1:1' | '16:9' } = { 
        numberOfImages: 1 
    };

    switch (state.createFunction) {
        case 'sticker':
            finalPrompt = `Uma figurinha recortada de ${prompt}, arte vetorial, fundo branco, alta qualidade, cores vibrantes.`;
            config.aspectRatio = '1:1';
            break;
        case 'text':
            finalPrompt = `Um logotipo profissional e minimalista para "${prompt}", vetor, SVG, simples, linhas limpas.`;
            config.aspectRatio = '1:1';
            break;
        case 'comic':
            finalPrompt = `Ilustração de painel de história em quadrinhos de "${prompt}", ação dinâmica, linhas ousadas, cores vibrantes, pontos de meio-tom.`;
            config.aspectRatio = '1:1';
            break;
        case 'thumbnail':
            finalPrompt = `Miniatura (thumbnail) do YouTube para um vídeo sobre "${prompt}", profissional, chamativa, alto contraste, cores vibrantes, texto claro, visuais envolventes.`;
            config.aspectRatio = '16:9';
            break;
        case 'free':
        default:
            finalPrompt = prompt;
            config.aspectRatio = '1:1';
            break;
    }

    const response = await ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: finalPrompt,
        config: config
    });
    
    const imageBytes = response.generatedImages[0]?.image?.imageBytes;
    if (imageBytes) {
        displayGeneratedImage(imageBytes);
    } else {
       throw new Error("A API não retornou uma imagem.");
    }
}

async function runEditMode(prompt: string) {
    const parts: Part[] = [];
    
    if (state.editFunction === 'compose') {
        if (!state.images[1].base64 || !state.images[2].base64) {
            alert('Por favor, envie as duas imagens para a função Mesclar.');
            throw new Error("Imagens ausentes para a composição.");
        }
        parts.push({ inlineData: { data: state.images[1].base64, mimeType: state.images[1].mimeType! } });
        parts.push({ text: `\ne\n` });
        parts.push({ inlineData: { data: state.images[2].base64, mimeType: state.images[2].mimeType! } });
        parts.push({ text: `\nCombine estas duas imagens de forma integrada. Use o seguinte como guia: ${prompt}` });

    } else {
        if (!state.images[1].base64) {
            alert('Por favor, envie uma imagem para editar.');
            throw new Error("Imagem ausente para edição.");
        }
        parts.push({ inlineData: { data: state.images[1].base64, mimeType: state.images[1].mimeType! } });
        parts.push({ text: prompt });
    }

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: { parts },
        config: { responseModalities: [Modality.IMAGE, Modality.TEXT] }
    });

    const imagePart = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (imagePart?.inlineData) {
        displayGeneratedImage(imagePart.inlineData.data);
    } else {
        throw new Error("A API não retornou uma imagem editada.");
    }
}

function displayGeneratedImage(base64: string) {
    state.generatedImage = base64;
    const imageUrl = `data:image/png;base64,${base64}`;
    generatedImageEl.src = imageUrl;
    imageContainer.style.display = 'block';

    if (window.innerWidth <= 768) {
        modalImageEl.src = imageUrl;
        mobileModal.classList.add('show');
    }
}

// --- EVENT HANDLERS & UI BINDINGS ---

function handleImageUpload(input: HTMLInputElement, previewId: string, imageSlot: number = 1) {
    const file = input.files?.[0];
    if (!file) return;

    const preview = document.getElementById(previewId) as HTMLImageElement;
    if (preview) {
        preview.src = URL.createObjectURL(file);
        preview.style.display = 'block';
    }
    
    const reader = new FileReader();
    reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        state.images[imageSlot] = { base64: base64String, mimeType: file.type };
    };
    reader.readAsDataURL(file);
}

function handleModeToggle(newMode: string) {
    if (state.mode === newMode || !newMode) return;
    state.mode = newMode;
    state.images = { 1: { base64: null, mimeType: null }, 2: { base64: null, mimeType: null } };
    
    // Clear previews
    (document.getElementById('imagePreview') as HTMLImageElement).style.display = 'none';
    (document.getElementById('imagePreview1') as HTMLImageElement).style.display = 'none';
    (document.getElementById('imagePreview2') as HTMLImageElement).style.display = 'none';
    (document.getElementById('imageUpload') as HTMLInputElement).value = '';
    (document.getElementById('imageUpload1') as HTMLInputElement).value = '';
    (document.getElementById('imageUpload2') as HTMLInputElement).value = '';

    updateUI();
}

function handleFunctionSelect(card: HTMLElement) {
    const parentId = card.closest('.functions-section')?.id;
    const functionName = card.dataset.function;

    if (!functionName) return;

    if (parentId === 'createFunctions') {
        state.createFunction = functionName;
    } else if (parentId === 'editFunctions') {
        state.editFunction = functionName;
    }
    
    card.parentElement?.querySelectorAll('.function-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    
    updateUI();
}

function backToEditFunctions() {
    state.editFunction = 'add-remove'; // Reset to default
    const firstEditCard = document.querySelector('#editFunctions .function-card[data-function="add-remove"]') as HTMLElement;
    if (firstEditCard) {
        handleFunctionSelect(firstEditCard);
    }
    updateUI();
}

function downloadImage() {
    if (!state.generatedImage) return;
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${state.generatedImage}`;
    link.download = `mestre_ai_studio_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function editCurrentImage() {
    if (!state.generatedImage) return;

    handleModeToggle('edit'); // Switch to edit mode

    // Wait a moment for the DOM to update
    setTimeout(() => {
        state.images[1] = { base64: state.generatedImage, mimeType: 'image/png' };
        const preview = document.getElementById('imagePreview') as HTMLImageElement;
        if(preview) {
            preview.src = `data:image/png;base64,${state.generatedImage}`;
            preview.style.display = 'block';
        }
    }, 50);
}

function closeModal() {
    mobileModal.classList.remove('show');
}

function editFromModal() {
    editCurrentImage();
    closeModal();
}

function downloadFromModal() {
    downloadImage();
}

function newImageFromModal() {
    handleModeToggle('create');
    imageContainer.style.display = 'none';
    resultPlaceholder.style.display = 'flex';
    promptInput.value = '';
    closeModal();
}

// --- INITIALIZATION ---
function initializeApp() {
    // Query DOM elements
    promptInput = document.getElementById('prompt') as HTMLTextAreaElement;
    generateBtn = document.getElementById('generateBtn') as HTMLButtonElement;
    btnText = generateBtn.querySelector('.btn-text') as HTMLSpanElement;
    spinner = generateBtn.querySelector('.spinner') as HTMLDivElement;
    createFunctionsDiv = document.getElementById('createFunctions') as HTMLDivElement;
    editFunctionsDiv = document.getElementById('editFunctions') as HTMLDivElement;
    twoImagesSection = document.getElementById('twoImagesSection') as HTMLDivElement;
    dynamicContentDiv = document.querySelector('.dynamic-content') as HTMLDivElement;
    uploadArea = document.getElementById('uploadArea') as HTMLDivElement;
    resultPlaceholder = document.getElementById('resultPlaceholder') as HTMLDivElement;
    loadingContainer = document.getElementById('loadingContainer') as HTMLDivElement;
    imageContainer = document.getElementById('imageContainer') as HTMLDivElement;
    generatedImageEl = document.getElementById('generatedImage') as HTMLImageElement;
    mobileModal = document.getElementById('mobileModal') as HTMLDivElement;
    modalImageEl = document.getElementById('modalImage') as HTMLImageElement;
    modeButtons = document.querySelectorAll('.mode-btn');
    functionCards = document.querySelectorAll('.function-card');

    // Attach event listeners
    modeButtons.forEach(btn => btn.addEventListener('click', () => handleModeToggle(btn.dataset.mode!)));
    functionCards.forEach(card => card.addEventListener('click', () => handleFunctionSelect(card)));

    // Expose functions to global scope for inline onclick handlers
    Object.assign(window, {
        generateImage,
        handleImageUpload,
        backToEditFunctions,
        editCurrentImage,
        downloadImage,
        editFromModal,
        downloadFromModal,
        newImageFromModal,
    });

    // Initial UI render
    updateUI();
}

// Run app
document.addEventListener('DOMContentLoaded', initializeApp);
