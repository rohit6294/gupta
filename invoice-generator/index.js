// ---!!!--- IMPORTANT! ---!!!---
// YOU MUST REPLACE THIS with the firebaseConfig from your NEW "Gupta Enterprise" Firebase project.
// This config is still for "ms-shop-1b096".

const firebaseConfig = {
  apiKey: "AIzaSyCWTYJhfC70hPO2N9fDRATMsv4Z_IRKzvs",
  authDomain: "gupta-enterprise-invoice.firebaseapp.com",
  projectId: "gupta-enterprise-invoice",
  storageBucket: "gupta-enterprise-invoice.firebasestorage.app",
  messagingSenderId: "980097246447",
  appId: "1:980097246447:web:31a85d5c0774707a06271a",
  measurementId: "G-3G3MR5QV48"
};

// ---!!!--- IMPORTANT! ---!!!---
// YOU MUST REPLACE THIS with the Google Apps Script URL from your NEW Google Sheet.
const scriptURL = 'https://script.google.com/macros/s/AKfycby6X3f-7g6K2R5qRXsJ3aJJ8hxdbTfPzUFzsPDTizpEC2m9lR65hfUbfK27_YCEzMAF/exec';


// --- INITIALIZATION ---
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

let editInvoiceId = null;
let grandTotalForSheet = 0;
let invoiceProducts = [];
let generatedInvoiceInfo = null; // To hold the potential invoice number details

// --- UTILITY FUNCTIONS ---
function numberToWords(num) {
    if (num === 0) return 'ZERO';
    const belowTwenty = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

    function toWords(n) {
        let word = '';
        if (n === 0) return word;
        if (n < 20) {
            word = belowTwenty[n];
        } else if (n < 100) {
            word = tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + belowTwenty[n % 10] : '');
        } else if (n < 1000) {
            word = belowTwenty[Math.floor(n / 100)] + ' HUNDRED' + (n % 100 !== 0 ? ' AND ' + toWords(n % 100) : '');
        } else if (n < 100000) {
            word = toWords(Math.floor(n / 1000)) + ' THOUSAND' + (n % 1000 !== 0 ? ' ' + toWords(n % 1000) : '');
        } else if (n < 10000000) {
            word = toWords(Math.floor(n / 100000)) + ' LAKH' + (n % 100000 !== 0 ? ' ' + toWords(n % 100000) : '');
        } else {
            word = toWords(Math.floor(n / 10000000)) + ' CRORE' + (n % 10000000 !== 0 ? ' ' + toWords(n % 10000000) : '');
        }
        return word;
    }
    const integerPart = Math.floor(num);
    const decimalPart = Math.round((num - integerPart) * 100);
    let words = toWords(integerPart);
    if (decimalPart > 0) {
        words += ' AND ' + toWords(decimalPart) + ' PAISA';
    }
    return words.replace(/\s\s+/g, ' ').trim();
}

function printInvoice(e) {
    document.body.classList.add("print");
    let el = document.getElementById("main_formm");
    el.classList.remove("hidden");
    html2pdf(el, {
        // UPDATED: Filename prefix to GE
        filename: 'GE#' + e + '.pdf',
        jsPDF: {
            unit: "mm",
            format: "a4",
            orientation: "portrait"
        },
        html2canvas: {
            scale: 2
        }
    });
}

document.addEventListener("DOMContentLoaded", function () {
    const urlParams = new URLSearchParams(window.location.search);
    editInvoiceId = urlParams.get('id');
    if (editInvoiceId) {
        loadInvoiceForEditing(editInvoiceId);
    }

    const selectorScreen = document.getElementById('invoice_type_selector');
    const mainContent = document.getElementById('main_content');
    const sample_form = document.getElementById('sample_form');
    const form_main = document.getElementById('form_main');
    const erickshawFields = document.getElementById('erickshaw_fields');
    const batteryFields = document.getElementById('battery_fields');
    const startBtn = document.getElementById('start_btn');
    const submitBtn = document.getElementById('but');
    const editBtn = document.getElementById('editBtn');
    const editBtnContainer = document.getElementById('editBtnContainer');
    const invoiceInput = document.getElementById('invoice');
    let currentInvoiceType = '';
    let currentBatteryGst = 0;

    selectorScreen.addEventListener('change', function (e) {
        if (e.target.name === 'invoice_type') {
            document.getElementById('battery_gst_rate_single').classList.add('hidden');
            document.getElementById('battery_gst_rate_combo').classList.add('hidden');
            if (e.target.value === 'battery') {
                document.getElementById('battery_gst_rate_single').classList.remove('hidden');
            } else if (e.target.value === 'combo') {
                document.getElementById('battery_gst_rate_combo').classList.remove('hidden');
            }
        }
    });

    startBtn.addEventListener('click', async function () {
        const selectedType = document.querySelector('input[name="invoice_type"]:checked');
        if (!selectedType) {
            alert('Please select an invoice type.');
            return;
        }
        startBtn.textContent = 'Generating...';
        startBtn.disabled = true;
        try {
            currentInvoiceType = selectedType.value;
            const nextInvoiceNumberString = await peekNextInvoiceNumber(currentInvoiceType);
            invoiceInput.value = nextInvoiceNumberString;
            invoiceInput.readOnly = true; // Making it readonly after fetching
            
            // UPDATED: Show/hide fields based on type
            erickshawFields.classList.add('hidden');
            batteryFields.classList.add('hidden');
            if (currentInvoiceType === 'erickshaw') {
                erickshawFields.classList.remove('hidden');
            } else if (currentInvoiceType === 'battery') {
                batteryFields.classList.remove('hidden');
                currentBatteryGst = document.getElementById('battery_gst_rate_single').value;
            } else if (currentInvoiceType === 'combo') {
                erickshawFields.classList.remove('hidden');
                batteryFields.classList.remove('hidden');
                currentBatteryGst = document.getElementById('battery_gst_rate_combo').value;
            }
            
            selectorScreen.classList.add('hidden');
            mainContent.classList.remove('hidden');
            form_main.classList.add('hidden');
            sample_form.classList.remove('hidden');
        } catch (error) {
            console.error("Error generating invoice number:", error);
            alert("Could not generate an invoice number. Please check your internet connection and try again.");
        } finally {
            startBtn.textContent = 'Start Generating';
            startBtn.disabled = false;
        }
    });

    submitBtn.addEventListener('click', function (e) {
        e.preventDefault();
        populateCommonInfo();
        let products = [];
        let grandTotal = 0;
        let totalTaxableValue = 0;
        let totalCgst = 0;
        let totalSgst = 0;
        
        const formatDetails = (detailsText) => {
            if (!detailsText) return '';
            return detailsText.toUpperCase().replace(/\n/g, '<br>');
        };

        if (currentInvoiceType === 'erickshaw' || currentInvoiceType === 'combo') {
            const price = parseFloat(document.getElementById('erickshaw_price_input').value) || 0;
            const product = calculateProductDetails(price, 5); // E-Rickshaw GST is fixed at 5%
            product.description = document.getElementById('car_details_input').value.toUpperCase();
            product.hsn = document.getElementById('erickshaw_hsn_input').value;
            product.quantity = document.getElementById('quantity_input').value;
            product.details = `${document.getElementById('color_input').value.toUpperCase()} COLOUR<br>CHASSIS NO:- ${document.getElementById('ch_input').value.toUpperCase()}<br>${formatDetails(document.getElementById('car_details_input2').value)}`;
            products.push(product);
        }
        if (currentInvoiceType === 'battery' || currentInvoiceType === 'combo') {
            const price = parseFloat(document.getElementById('battery_price_input').value) || 0;
            const product = calculateProductDetails(price, parseFloat(currentBatteryGst));
            product.description = document.getElementById('battery_name_input').value.toUpperCase();
            product.hsn = document.getElementById('battery_hsn_input').value;
            product.quantity = document.getElementById('battery_quantity_input').value;
            product.details = formatDetails(document.getElementById('battery_details_input').value);
            products.push(product);
        }

        clearInvoiceTables();
        products.forEach((p, index) => {
            totalTaxableValue += p.taxable;
            totalCgst += p.cgst;
            totalSgst += p.sgst;
            grandTotal += p.total;
            populateProductRow(index + 1, p);
            populateTaxSummaryRow(p);
        });

        const roundedValue = (grandTotal - (totalTaxableValue + totalCgst + totalSgst)).toFixed(2);
        document.getElementById('subtotal').textContent = totalTaxableValue.toFixed(2);
        document.getElementById('total_cgst').textContent = totalCgst.toFixed(2);
        document.getElementById('total_sgst').textContent = totalSgst.toFixed(2);
        document.getElementById('rounded').textContent = roundedValue >= 0 ? `+${roundedValue}` : roundedValue;
        document.getElementById('grand_total').textContent = grandTotal.toFixed(2);
        const totalTaxAmount = totalCgst + totalSgst;
        document.getElementById('amount_word').textContent = `${numberToWords(grandTotal)} ONLY.`;
        document.getElementById('tax_amount_words').textContent = `${numberToWords(totalTaxAmount)} ONLY.`;
        
        invoiceProducts = products;
        grandTotalForSheet = grandTotal;
        form_main.classList.remove("hidden");
    });

    const printBtn = document.getElementById('printBtn');
    printBtn.addEventListener('click', function () {
        sample_form.classList.add("hidden");
        const invoice_input_val = document.getElementById('invoice').value;
        saveOrUpdateInvoice();
        saveToGoogleSheet();
        // UPDATED: Pass just the invoice string, not the prefix
        printInvoice(invoice_input_val);
        setTimeout(() => {
            editBtnContainer.style.display = 'inline-block';
        }, 7000);
    });

    editBtn.addEventListener('click', function () {
        form_main.classList.add('hidden');
        sample_form.classList.remove('hidden');
        editBtnContainer.style.display = 'none';
    });

    function saveToGoogleSheet() {
        let detailsString = '';
        invoiceProducts.forEach(product => {
            const plainTextDetails = product.details.replace(/<br>/g, '\n').trim();
            detailsString += product.description + '\n' + plainTextDetails + '\n\n';
        });

        const formDataForSheet = new FormData();
        formDataForSheet.append('Date', document.getElementById('hidden_date').value);
        formDataForSheet.append('Invoice_no', document.getElementById('invoice').value);
        formDataForSheet.append('total_price', grandTotalForSheet.toFixed(2));
        formDataForSheet.append('Customer_name', document.getElementById('biller_name_input').value);
        formDataForSheet.append('GST_No', document.getElementById('gst_name_input').value);
        formDataForSheet.append('City', document.getElementById('city').value);
        formDataForSheet.append('P.O', document.getElementById('P.O').value);
        formDataForSheet.append('P.S', document.getElementById('P.S').value);
        formDataForSheet.append('District', document.getElementById('dist').value);
        formDataForSheet.append('Pincode', document.getElementById('pincode').value);
        formDataForSheet.append('details', detailsString.trim());
        
        fetch(scriptURL, {
                method: 'POST',
                body: formDataForSheet
            })
            .then(response => console.log("Successfully saved backup to Google Sheet."))
            .catch(error => console.error('Error saving to Google Sheet!', error.message));
    }

    async function saveOrUpdateInvoice() {
        const invoiceNo = document.getElementById('invoice').value;
        if (!invoiceNo) {
            alert('Please enter an invoice number before saving.');
            return;
        }
        
        const invoiceData = {
            invoice_no: invoiceNo,
            date: document.getElementById('date_input').value,
            customer_name: document.getElementById('biller_name_input').value,
            total_amount: grandTotalForSheet,
            formData: Object.fromEntries(new FormData(sample_form)),
            invoice_type: currentInvoiceType,
            battery_gst: currentBatteryGst,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        try {
            if (editInvoiceId) {
                // If editing, just update the existing doc
                await db.collection('invoices').doc(editInvoiceId).set(invoiceData, {
                    merge: true
                });
                alert(`Invoice #${invoiceNo} was updated successfully!`);
            } else {
                // If creating new, use a batch write to save invoice and update counter
                const counterRef = db.collection('counters').doc('invoiceCounters');
                const newInvoiceRef = db.collection('invoices').doc();
                
                const batch = db.batch();
                batch.set(newInvoiceRef, invoiceData);
                batch.update(counterRef, {
                    [generatedInvoiceInfo.counterField]: firebase.firestore.FieldValue.increment(1)
                });
                
                await batch.commit();
                alert(`Invoice #${invoiceNo} was saved successfully!`);
            }
        } catch (error) {
            console.error("Error saving invoice: ", error);
            alert("Error saving invoice. See console for details.");
        }
    }

    async function loadInvoiceForEditing(invoiceId) {
        try {
            const doc = await db.collection('invoices').doc(invoiceId).get();
            if (!doc.exists) {
                alert('Invoice not found!');
                return;
            }
            const invoiceData = doc.data();
            currentInvoiceType = invoiceData.invoice_type;
            currentBatteryGst = invoiceData.battery_gst;
            
            // Set the invoice type radio
            document.querySelector(`input[name="invoice_type"][value="${currentInvoiceType}"]`).checked = true;

            // Restore all form data
            for (const key in invoiceData.formData) {
                const element = sample_form.elements[key];
                if (element) {
                    element.value = invoiceData.formData[key];
                }
            }
            
            // Manually set the correct GST dropdown value
             if (currentInvoiceType === 'battery') {
                document.getElementById('battery_gst_rate_single').value = currentBatteryGst;
            } else if (currentInvoiceType === 'combo') {
                document.getElementById('battery_gst_rate_combo').value = currentBatteryGst;
            }

            // Show/hide relevant sections
            const erickshawFields = document.getElementById('erickshaw_fields');
            const batteryFields = document.getElementById('battery_fields');
            erickshawFields.classList.add('hidden');
            batteryFields.classList.add('hidden');
            
            if (invoiceData.invoice_type === 'erickshaw' || invoiceData.invoice_type === 'combo') {
                erickshawFields.classList.remove('hidden');
            }
            if (invoiceData.invoice_type === 'battery' || invoiceData.invoice_type === 'combo') {
                batteryFields.classList.remove('hidden');
            }
            
            // Show the form
            selectorScreen.classList.add('hidden');
            mainContent.classList.remove('hidden');
            sample_form.classList.remove('hidden');
            form_main.classList.add('hidden');

            // Manually set invoice number as it's not part of the form data
            document.getElementById('invoice').value = invoiceData.invoice_no;
            document.getElementById('invoice').readOnly = true; // Keep it readonly

            // Click submit to pre-populate the invoice view
            submitBtn.click(); 

            // Scroll to the form
            setTimeout(() => {
                sample_form.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }, 100);

        } catch (error) {
            console.error("Error loading invoice for editing: ", error);
        }
    }

    async function peekNextInvoiceNumber(invoiceType) {
        const counterRef = db.collection('counters').doc('invoiceCounters');
        let counterField = '';
        let formatPrefix = '';

        // UPDATED: Prefix for Gupta Enterprise
        if (invoiceType === 'battery') {
            counterField = 'lastBatteryNumber';
            formatPrefix = 'GE/B/';
        } else if (invoiceType === 'erickshaw') {
            counterField = 'lastErickshawNumber';
            formatPrefix = 'GE/E/';
        } else if (invoiceType === 'combo') {
            counterField = 'lastComboNumber';
            formatPrefix = 'GE/EB/';
        } else {
            throw new Error('Invalid invoice type');
        }

        const counterDoc = await counterRef.get();
        if (!counterDoc.exists) {
            // This is a critical error. The document MUST exist.
            // Tell the user to create it in the Firebase console.
            alert("CRITICAL ERROR: 'invoiceCounters' document not found in 'counters' collection. Please create it in your Firebase console.");
            throw "Counter document does not exist!";
        }
        const lastNumber = counterDoc.data()[counterField] || 0;
        const nextNumber = lastNumber + 1;
        
        generatedInvoiceInfo = {
            prefix: formatPrefix,
            number: nextNumber,
            counterField: counterField
        };
        return `${formatPrefix}${nextNumber}`;
    }

    function calculateProductDetails(totalPrice, gstRate) {
        const taxable = parseFloat((totalPrice / (1 + (gstRate / 100))).toFixed(2));
        const totalGst = totalPrice - taxable;
        const cgst = parseFloat((totalGst / 2).toFixed(2));
        const sgst = parseFloat((totalGst / 2).toFixed(2));
        return {
            total: totalPrice,
            taxable: taxable,
            gstRate: gstRate,
            cgst: cgst,
            sgst: sgst,
        };
    }

    function populateCommonInfo() {
        const dateValue = document.getElementById('date_input').value;
        const [year, month, day] = dateValue.split('-');
        const formattedDate = `${day}/${month}/${year}`;
        document.getElementById('date_output').textContent = formattedDate;
        document.getElementById('hidden_date').value = formattedDate;
        document.getElementById('invoice_bill').textContent = document.getElementById('invoice').value;
        document.getElementById('biller_name').textContent = document.getElementById('biller_name_input').value.toUpperCase();
        document.getElementById('city_output').textContent = `${document.getElementById('city').value.toUpperCase()} , ${document.getElementById('P.S').value.toUpperCase()} ,${document.getElementById('P.O').value.toUpperCase()}`;
        document.getElementById('dist_output').textContent = `${document.getElementById('dist').value.toUpperCase()} , WEST BENGAL`;
        document.getElementById('pincode_output').textContent = document.getElementById('pincode').value;
        document.getElementById('number_output').textContent = document.getElementById('biller_number_input').value;
        document.getElementById('aadhar_output').textContent = document.getElementById('biller_aadhar_input').value;
        document.getElementById('gstname').textContent = document.getElementById('gst_name_input').value.toUpperCase();
    }

    function clearInvoiceTables() {
        document.getElementById('product_1_row').classList.add('hidden');
        document.getElementById('product_2_row').classList.add('hidden');
        document.getElementById('tax_summary_body').innerHTML = '';
    }

    function populateProductRow(index, product) {
        const row = document.getElementById(`product_${index}_row`);
        if (row) {
            row.classList.remove('hidden');
            document.getElementById(`p${index}_description`).textContent = product.description;
            document.getElementById(`p${index}_details`).innerHTML = product.details;
            document.getElementById(`p${index}_hsn`).textContent = product.hsn;
            document.getElementById(`p${index}_quantity`).textContent = `${product.quantity} NOS`;
            document.getElementById(`p${index}_rate`).textContent = (product.taxable / product.quantity).toFixed(2);
            document.getElementById(`p${index}_amount`).textContent = product.taxable.toFixed(2);
        }
    }

    function populateTaxSummaryRow(product) {
        const taxBody = document.getElementById('tax_summary_body');
        const row = taxBody.insertRow();
        row.innerHTML = `
            <td>${product.hsn}</td>
            <td>${product.taxable.toFixed(2)}</td>
            <td>${(product.gstRate / 2).toFixed(2)}%</td>
            <td>${product.cgst.toFixed(2)}</td>
            <td>${(product.gstRate / 2).toFixed(2)}%</td>
            <td>${product.sgst.toFixed(2)}</td>
            <td>${(product.cgst + product.sgst).toFixed(2)}</td>
        `;
    }
});
