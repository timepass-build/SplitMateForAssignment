// One example group is shown on the first visit. Money is stored in cents.
let groups = [{
    name: "Lake Como weekend",
    members: ["Alex", "Jamie", "Sam"],
    expenses: [
        { title: "Villa stay", amount: 12000, payer: "Alex", shared: ["Alex", "Jamie", "Sam"] },
        { title: "Dinner", amount: 4200, payer: "Jamie", shared: ["Alex", "Jamie", "Sam"] },
        { title: "Ferry tickets", amount: 1800, payer: "Jamie", shared: ["Alex", "Jamie", "Sam"] }
    ],
    payments: []
}];
let current = 0;
let editing = -1;
let suggestion = null;

function byId(id) {
    return document.getElementById(id);
}

function money(cents) {
    return "$" + (cents / 100).toFixed(2);
}

try {
    const saved = JSON.parse(localStorage.getItem("splitMate"));
    if (saved) {
        groups = saved.groups;
        current = saved.current;
    }
} catch {
    byId("warning").hidden = false;
}

function save() {
    try {
        localStorage.setItem("splitMate", JSON.stringify({ groups, current }));
    } catch {
        byId("warning").hidden = false;
    }
    displayGroup();
}

// Credit the payer and subtract each participant's share.
function calculateBalances(group) {
    const balances = Object.create(null);
    for (const name of group.members) {
        balances[name] = 0;
    }

    for (const expense of group.expenses) {
        balances[expense.payer] += expense.amount;
        const share = Math.floor(expense.amount / expense.shared.length);
        const extra = expense.amount % expense.shared.length;

        // Give the first few participants one extra cent when division is uneven.
        expense.shared.forEach((name, index) => {
            balances[name] -= share;
            if (index < extra) balances[name] -= 1;
        });
    }

    // Repayments change balances without increasing total spending.
    for (const payment of group.payments) {
        balances[payment.from] += payment.amount;
        balances[payment.to] -= payment.amount;
    }
    return balances;
}

// Match one person who owes money with one who should receive it.
function nextPayment(balances) {
    const names = Object.keys(balances);
    const from = names.find(name => balances[name] < 0);
    const to = names.find(name => balances[name] > 0);
    if (!from || !to) return null;

    const amount = Math.min(-balances[from], balances[to]);
    return { from, to, amount };
}

// Create an element using plain text so names and descriptions display safely.
function add(parent, tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
}

function avatar(parent, name) {
    const badge = add(parent, "span", name.slice(0, 2).toUpperCase());
    badge.className = "avatar";
    badge.title = name;
    const colors = ["#cef0d5", "#e6ddff", "#ffdfc3", "#cbeaf5"];
    badge.style.background = colors[groups[current].members.indexOf(name) % colors.length];
}

function displayGroup() {
    const group = groups[current];
    byId("groups").replaceChildren();
    groups.forEach((item, index) => {
        byId("groups").add(new Option(item.name, index));
    });
    byId("groups").value = current;

    const filter = byId("filter").value;
    byId("filter").replaceChildren(new Option("All payers", ""));
    byId("avatars").replaceChildren();
    for (const name of group.members) {
        avatar(byId("avatars"), name);
        byId("filter").add(new Option(name, name));
    }
    if (group.members.includes(filter)) byId("filter").value = filter;
    const count = group.members.length;
    byId("count").textContent = count === 1 ? "1 member" : count + " members";

    let total = 0;
    for (const expense of group.expenses) total += expense.amount;
    byId("total").textContent = money(total);
    byId("average").textContent = count ? money(total / count) : "$0.00";
    displayExpenses();
    displayBalances();
    displayMembers();
}

function displayExpenses() {
    const list = byId("expenses");
    list.replaceChildren();
    const filter = byId("filter").value;
    groups[current].expenses.forEach((expense, index) => {
        if (filter && expense.payer !== filter) return;
        const row = add(list, "div", "");
        const details = add(row, "div", "");
        add(details, "strong", expense.title);
        add(details, "small", "Paid by " + expense.payer);
        add(row, "strong", money(expense.amount));
        add(row, "button", "Edit").onclick = () => openExpense(index);
    });
    if (!list.children.length) add(list, "p", "No expenses yet. Add a shared cost to get started.");
}

function displayBalances() {
    const group = groups[current];
    const balances = calculateBalances(group);
    const list = byId("balances");
    list.replaceChildren();
    for (const name of group.members) {
        const row = add(list, "div", "");
        avatar(row, name);
        add(row, "span", name);
        const status = add(row, "strong", "Settled");
        if (balances[name] > 0) {
            status.textContent = "Gets " + money(balances[name]);
            status.className = "credit";
        }
        if (balances[name] < 0) {
            status.textContent = "Owes " + money(-balances[name]);
            status.className = "debt";
        }
    }

    suggestion = nextPayment(balances);
    let message = group.members.length ? "Everyone is settled." : "Add members to start splitting expenses.";
    if (suggestion) {
        message = suggestion.from + " → " + suggestion.to + "   " + money(suggestion.amount);
    }
    byId("suggestion").textContent = message;
    byId("settle").hidden = !suggestion;
    byId("undo").hidden = !group.payments.length;
}

byId("settle").onclick = function () {
    if (!suggestion || !confirm("Has this payment already been made?")) return;
    groups[current].payments.push(suggestion);
    save();
};

byId("undo").onclick = function () {
    const payments = groups[current].payments;
    const last = payments[payments.length - 1];
    if (!confirm("Undo " + money(last.amount) + " from " + last.from + " to " + last.to + "?")) return;
    payments.pop();
    save();
};

// Groups and members
byId("filter").onchange = displayExpenses;
byId("groups").onchange = function () {
    current = Number(this.value);
    byId("filter").value = "";
    save();
};

byId("newGroup").onclick = () => byId("groupDialog").showModal();
byId("manage").onclick = () => byId("memberDialog").showModal();

byId("groupForm").onsubmit = function (event) {
    event.preventDefault();
    const name = byId("groupName").value.trim();
    if (!name || groups.some(g => g.name.toLowerCase() === name.toLowerCase())) {
        return alert("Enter a new group name.");
    }
    groups.push({ name, members: [], expenses: [], payments: [] });
    current = groups.length - 1;
    this.reset();
    byId("groupDialog").close();
    save();
    byId("memberDialog").showModal();
};

byId("memberForm").onsubmit = function (event) {
    event.preventDefault();
    const name = byId("memberName").value.trim();
    const members = groups[current].members;
    if (!name || members.some(m => m.toLowerCase() === name.toLowerCase())) {
        return alert("Enter a different name for each member.");
    }
    members.push(name);
    this.reset();
    save();
    byId("memberName").focus();
};

function displayMembers() {
    const group = groups[current];
    const list = byId("members");
    list.replaceChildren();
    group.members.forEach((name, index) => {
        const row = add(list, "div", "");
        add(row, "span", name);
        add(row, "button", "Remove").onclick = function () {
            const hasExpense = group.expenses.some(e => e.payer === name || e.shared.includes(name));
            const hasPayment = group.payments.some(p => p.from === name || p.to === name);
            if (hasExpense || hasPayment) return alert("This member is still linked to an expense or payment.");
            group.members.splice(index, 1);
            save();
        };
    });
}

// The same form handles both adding and editing an expense.
byId("addExpense").onclick = () => openExpense(-1);

function openExpense(index) {
    const group = groups[current];
    if (!group.members.length) return byId("memberDialog").showModal();
    editing = index;
    const expense = group.expenses[index];
    byId("formTitle").textContent = expense ? "Edit expense" : "Add expense";
    byId("removeExpense").hidden = !expense;
    byId("description").value = expense ? expense.title : "";
    byId("amount").value = expense ? money(expense.amount).slice(1) : "";
    byId("payer").replaceChildren();
    byId("participants").replaceChildren();

    for (const name of group.members) {
        byId("payer").add(new Option(name, name));
        const label = add(byId("participants"), "label", "");
        const box = add(label, "input", "");
        box.type = "checkbox";
        box.value = name;
        box.checked = expense ? expense.shared.includes(name) : true;
        label.append(name);
    }
    if (expense) byId("payer").value = expense.payer;
    byId("expenseDialog").showModal();
}

byId("expenseForm").onsubmit = function (event) {
    event.preventDefault();
    const title = byId("description").value.trim();
    const amount = Math.round(Number(byId("amount").value) * 100);
    const payer = byId("payer").value;
    const shared = [];
    for (const box of document.querySelectorAll("#participants input:checked")) {
        shared.push(box.value);
    }
    if (!title || !shared.length) return alert("Enter a description and select at least one participant.");

    const expenses = groups[current].expenses;
    const expense = { title, amount, payer, shared };
    if (editing === -1) expenses.push(expense);
    else expenses[editing] = expense;

    byId("filter").value = "";
    byId("expenseDialog").close();
    save();
};

byId("removeExpense").onclick = function () {
    if (!confirm("Delete this expense? Recorded repayments will stay.")) return;
    groups[current].expenses.splice(editing, 1);
    byId("expenseDialog").close();
    save();
};

for (const button of document.querySelectorAll(".close")) {
    button.onclick = () => button.closest("dialog").close();
}

displayGroup();
