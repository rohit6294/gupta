// Your Firebase Config and Generator URL are here
const firebaseConfig = {
  apiKey: "AIzaSyCWTYJhfC70hPO2N9fDRATMsv4Z_IRKzvs",
  authDomain: "gupta-enterprise-invoice.firebaseapp.com",
  projectId: "gupta-enterprise-invoice",
  storageBucket: "gupta-enterprise-invoice.firebasestorage.app",
  messagingSenderId: "980097246447",
  appId: "1:980097246447:web:31a85d5c0774707a06271a",
  measurementId: "G-3G3MR5QV48"
};
const INVOICE_GENERATOR_URL = 'http://127.0.0.1:5500/invoice-generator/index.html';

// --- INITIALIZATION ---
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// --- DOM ELEMENTS ---
const loginView = document.getElementById('login-view');
const dashboardView = document.getElementById('dashboard-view');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const invoicesList = document.getElementById('invoicesList');
const searchInput = document.getElementById('searchInput');
const loginError = document.getElementById('login-error');
const detailsDialog = document.getElementById('detailsDialog');
const dialogTitle = document.getElementById('dialogTitle');
const dialogContent = document.getElementById('dialogContent');
const dialogEditBtn = document.getElementById('dialogEditBtn');
const closeDialogBtn = document.getElementById('closeDialogBtn');
let allInvoices = [];

// --- Filter State Variables ---
let currentTypeFilter = 'all';
let currentStartDate = null;
let currentEndDate = null;

// --- AUTHENTICATION ---
auth.onAuthStateChanged(user => {
    if (user) {
        loginView.classList.add('hidden');
        dashboardView.classList.remove('hidden');
        fetchInvoices();
    } else {
        loginView.classList.remove('hidden');
        dashboardView.classList.add('hidden');
    }
});

loginBtn.addEventListener('click', () => {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    loginError.classList.add('hidden');
    auth.signInWithEmailAndPassword(email, password)
        .catch(error => {
            loginError.textContent = error.message;
            loginError.classList.remove('hidden');
        });
});

logoutBtn.addEventListener('click', () => auth.signOut());

// --- INVOICE MANAGEMENT ---
async function fetchInvoices() {
    try {
        let query = db.collection('invoices');

        if (currentTypeFilter !== 'all') {
            query = query.where('invoice_type', '==', currentTypeFilter);
        }
        if (currentStartDate) {
            query = query.where('date', '>=', currentStartDate);
        }
        if (currentEndDate) {
            query = query.where('date', '<=', currentEndDate);
        }

        const snapshot = await query.orderBy('date', 'desc').get();
        allInvoices = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        renderInvoices(allInvoices);
    } catch (error) {
        console.error("Error fetching invoices: ", error);
        invoicesList.innerHTML = `<tr><td colspan="5">Error: ${error.message}. Check the console (F12) for a link to create the necessary database index in Firebase.</td></tr>`;
    }
}

function renderInvoices(invoices) {
    invoicesList.innerHTML = '';
    if (invoices.length === 0) {
        invoicesList.innerHTML = '<tr><td colspan="5" style="text-align: center;">No invoices found for the selected filters.</td></tr>';
        return;
    }
    invoices.forEach(inv => {
        const tr = document.createElement('tr');
        const formattedDate = inv.date ? new Date(inv.date).toLocaleDateString('en-GB') : 'N/A';
        const totalAmount = inv.total_amount ? inv.total_amount.toFixed(2) : '0.00';
        
        tr.innerHTML = `
            <td>${inv.invoice_no || 'N/A'}</td>
            <td>${formattedDate}</td>
            <td>${inv.customer_name || 'N/A'}</td>
            <td>₹${totalAmount}</td>
            <td>
                <button class="action-btn details-btn" data-id="${inv.id}">Details</button>
                <button class="action-btn delete-btn" data-id="${inv.id}">Delete</button>
            </td>
        `;
        invoicesList.appendChild(tr);
    });
}

// --- EVENT LISTENERS ---
document.querySelector('.filter-tabs').addEventListener('click', (e) => {
    if (e.target.classList.contains('tab-btn')) {
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        e.target.classList.add('active');
        currentTypeFilter = e.target.dataset.type;
        fetchInvoices();
    }
});

document.getElementById('filterBtn').addEventListener('click', () => {
    currentStartDate = document.getElementById('startDate').value;
    currentEndDate = document.getElementById('endDate').value;
    fetchInvoices();
});

document.getElementById('exportBtn').addEventListener('click', () => {
    exportToCSV(allInvoices);
});

searchInput.addEventListener('input', e => {
    const searchTerm = e.target.value.toLowerCase();
    const filteredInvoices = allInvoices.filter(inv => 
        (inv.invoice_no && inv.invoice_no.toLowerCase().includes(searchTerm)) || 
        (inv.customer_name && inv.customer_name.toLowerCase().includes(searchTerm))
    );
    renderInvoices(filteredInvoices);
});

invoicesList.addEventListener('click', e => {
    const id = e.target.dataset.id;
    if (!id) return;
    if (e.target.classList.contains('details-btn')) {
        showDetailsModal(id);
    }
    if (e.target.classList.contains('delete-btn')) {
        if (confirm('Are you sure you want to permanently delete this invoice?')) {
            db.collection('invoices').doc(id).delete().then(() => fetchInvoices());
        }
    }
});

closeDialogBtn.addEventListener('click', () => detailsDialog.close());

// --- HELPER FUNCTIONS ---
function showDetailsModal(invoiceId) {
    const invoice = allInvoices.find(inv => inv.id === invoiceId);
    if (!invoice) return;
    dialogTitle.textContent = `Details for Invoice #${invoice.invoice_no}`;
    const createDetailItem = (label, value) => {
        if (!value) return ''; 
        return `
            <div class="detail-item">
                <div class="detail-label">${label}:</div>
                <div class="detail-value">${value.replace(/\n/g, '<br>')}</div>
            </div>`;
    };
    let detailsHtml = '<h3 class="detail-section-title">Customer Details</h3>';
    detailsHtml += createDetailItem('Customer Name', invoice.formData.Customer_name);
    detailsHtml += createDetailItem('Mobile Number', invoice.formData.biller_number);
    detailsHtml += createDetailItem('Aadhar', invoice.formData.biller_aadhar);
    detailsHtml += createDetailItem('GSTIN', invoice.formData.GST_No);
    detailsHtml += createDetailItem('City', invoice.formData.City);
    detailsHtml += createDetailItem('P.S', invoice.formData['P.S']);
    detailsHtml += createDetailItem('P.O', invoice.formData['P.O']);
    detailsHtml += createDetailItem('District', invoice.formData.Distric);
    detailsHtml += createDetailItem('Pincode', invoice.formData.Pincode);
    if (invoice.invoice_type === 'erickshaw' || invoice.invoice_type === 'combo') {
        detailsHtml += '<h3 class="detail-section-title">E-Rickshaw Details</h3>';
        detailsHtml += createDetailItem('Total Price', `₹${parseFloat(invoice.formData.erickshaw_price).toFixed(2)}`);
        detailsHtml += createDetailItem('Description', invoice.formData.E_rickshaw_name);
        detailsHtml += createDetailItem('HSN', invoice.formData.erickshaw_hsn);
        detailsHtml += createDetailItem('Quantity', invoice.formData.Quantity);
        detailsHtml += createDetailItem('Color', invoice.formData.Color);
        detailsHtml += createDetailItem('Chassis No', invoice.formData.Chassis_no);
        detailsHtml += createDetailItem('Other Details', invoice.formData.Other_details);
    }
    if (invoice.invoice_type === 'battery' || invoice.invoice_type === 'combo') {
        detailsHtml += '<h3 class="detail-section-title">Battery Details</h3>';
        detailsHtml += createDetailItem('Total Price', `₹${parseFloat(invoice.formData.battery_price).toFixed(2)}`);
        detailsHtml += createDetailItem('Description', invoice.formData.battery_name);
        detailsHtml += createDetailItem('HSN', invoice.formData.battery_hsn);
        detailsHtml += createDetailItem('Quantity', invoice.formData.battery_quantity);
        detailsHtml += createDetailItem('Other Details', invoice.formData.battery_details);
    }
    dialogContent.innerHTML = detailsHtml;
    dialogEditBtn.onclick = () => {
        window.open(`${INVOICE_GENERATOR_URL}?id=${invoiceId}`, '_blank');
        detailsDialog.close();
    };
    detailsDialog.showModal();
}

function exportToCSV(invoices) {
    if (invoices.length === 0) {
        alert("No data to export!");
        return;
    }
    const headers = ['Invoice #', 'Date', 'Customer Name', 'Total Amount', 'GSTIN', 'Chassis No', 'E-Rickshaw Description', 'Battery Description'];
    let csvContent = headers.join(',') + '\r\n';
    invoices.forEach(inv => {
        const rowData = [
            inv.invoice_no,
            inv.date,
            inv.customer_name,
            inv.total_amount,
            inv.formData.GST_No || '',
            inv.formData.Chassis_no || '',
            (inv.formData.E_rickshaw_name || '').replace(/,/g, ''),
            (inv.formData.battery_name || '').replace(/,/g, '')
        ];
        const row = rowData.join(',');
        csvContent += row + '\r\n';
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", `invoice_export_${new Date().toISOString().slice(0,10)}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}