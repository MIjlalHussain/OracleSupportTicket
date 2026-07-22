const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = path.join(__dirname, 'tickets.json');

app.use(express.json());
app.use(express.static(__dirname));

function ensureDataFile() {
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, '[]', 'utf8');
    }
}

function readTickets() {
    ensureDataFile();
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    try {
        return JSON.parse(raw);
    } catch (error) {
        return [];
    }
}

function writeTickets(tickets) {
    ensureDataFile();
    fs.writeFileSync(DATA_FILE, JSON.stringify(tickets, null, 2), 'utf8');
}

app.get('/api/tickets', (_req, res) => {
    res.json(readTickets());
});

app.post('/api/tickets', (req, res) => {
    const payload = req.body;
    if (!Array.isArray(payload)) {
        return res.status(400).json({ error: 'Expected an array of ticket records.' });
    }

    writeTickets(payload);
    return res.status(201).json(payload);
});

app.put('/api/tickets/:id', (req, res) => {
    const { id } = req.params;
    const updates = req.body;
    const tickets = readTickets();
    const index = tickets.findIndex((ticket) => ticket.id === id);

    if (index === -1) {
        return res.status(404).json({ error: 'Ticket not found.' });
    }

    const updatedTicket = {
        ...tickets[index],
        ...updates,
        updatedAt: new Date().toISOString(),
    };

    tickets[index] = updatedTicket;
    writeTickets(tickets);
    return res.json(updatedTicket);
});

app.delete('/api/tickets/:id', (req, res) => {
    const { id } = req.params;
    const tickets = readTickets();
    const filtered = tickets.filter((ticket) => ticket.id !== id);

    if (filtered.length === tickets.length) {
        return res.status(404).json({ error: 'Ticket not found.' });
    }

    writeTickets(filtered);
    return res.json({ deleted: true, id });
});

function startServer(port) {
    const server = app.listen(port, () => {
        console.log(`Oracle Support Portal running at http://localhost:${port}`);
    });

    server.on('error', (error) => {
        if (error.code === 'EADDRINUSE' && port < DEFAULT_PORT + 10) {
            console.warn(`Port ${port} is busy. Retrying on ${port + 1}...`);
            startServer(port + 1);
            return;
        }

        console.error(error);
        process.exit(1);
    });
}

startServer(DEFAULT_PORT);
