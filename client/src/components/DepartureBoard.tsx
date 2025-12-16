import { useState, useEffect } from 'react';
import axios from 'axios';

interface Departure {
    line: string;
    direction: string;
    time: string; // ISO timestamp
    plannedTime?: string;
    delay?: number; // In minutes
    platform?: string;
}

interface Props {
    stationId?: string;
    stationName?: string;
    onClose: () => void;
}

export default function DepartureBoard({ stationId, stationName, onClose }: Props) {
    const [departures, setDepartures] = useState<Departure[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!stationId) return;

        const fetchDepartures = async () => {
            setLoading(true);
            setError(null);
            try {
                // API Call to Spring Boot Backend
                const response = await axios.get(`http://localhost:8080/api/station/${stationId}/departures`);
                // Adapt response to interface
                const data = response.data.map((d: any) => ({
                    line: d.line || d.routeShortName,
                    direction: d.direction || d.tripHeadsign,
                    time: d.departureTime,
                    delay: d.delay || 0,
                    platform: d.platform
                }));
                setDepartures(data);
            } catch (err) {
                console.error("Failed to fetch departures", err);
                setError("Could not load departures. Please try again.");
            } finally {
                setLoading(false);
            }
        };

        fetchDepartures();
        const interval = setInterval(fetchDepartures, 30000); // Auto-refresh
        return () => clearInterval(interval);

    }, [stationId]);

    return (
        <div className="fixed top-4 right-4 w-96 glass-panel rounded-xl overflow-hidden flex flex-col max-h-[90vh] z-50 animate-fade-in-right">
            {/* Header */}
            <div className="p-4 border-b border-gray-700/50 flex justify-between items-center bg-gray-900/50">
                <div>
                    <h2 className="text-xl font-bold text-white tracking-tight">{stationName || 'Station'}</h2>
                    <p className="text-xs text-gray-400 uppercase tracking-wider font-medium">Live Departures</p>
                </div>
                <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors p-2 hover:bg-gray-700 rounded-lg">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
            </div>

            {/* List */}
            <div className="overflow-y-auto flex-1 p-2 space-y-2 custom-scrollbar">
                {loading && departures.length === 0 && (
                    <div className="flex justify-center items-center h-40">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
                    </div>
                )}

                {error && (
                    <div className="p-4 text-red-500 text-center bg-red-900/20 rounded-lg border border-red-500/20 m-2">
                        {error}
                    </div>
                )}

                {departures.map((dep, i) => {
                    // Logic for delay color
                    const isDelayed = (dep.delay || 0) > 0;
                    const timeString = new Date(dep.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                    return (
                        <div key={i} className="group relative bg-gray-800/50 hover:bg-gray-700/80 p-3 rounded-lg border border-gray-700/50 transition-all duration-200 hover:shadow-lg hover:border-gray-600">
                            <div className="flex justify-between items-center mb-1">
                                <div className="flex items-center space-x-3">
                                    <span className={`px-2 py-0.5 rounded font-bold text-sm min-w-[3rem] text-center ${getLineColorClass(dep.line)}`}>
                                        {dep.line}
                                    </span>
                                    <span className="font-semibold text-gray-100 truncate max-w-[120px]" title={dep.direction}>
                                        {dep.direction}
                                    </span>
                                </div>
                                <div className="text-right">
                                    <div className={`font-mono font-bold text-lg ${isDelayed ? 'text-red-400' : 'text-green-400'}`}>
                                        {timeString}
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-between text-xs text-gray-400 px-1">
                                <span>Pl. {dep.platform || '?'}</span>
                                {isDelayed && <span>+{dep.delay} min</span>}
                            </div>
                        </div>
                    );
                })}

                {!loading && departures.length === 0 && !error && (
                    <div className="text-center text-gray-500 py-10">No departures found.</div>
                )}
            </div>
        </div>
    );
}

function getLineColorClass(line: string) {
    line = line.toLowerCase();
    if (line.includes('ice') || line.includes('ic')) return 'bg-red-600 text-white shadow-red-900/50 shadow-md';
    if (line.includes('re') || line.includes('rb')) return 'bg-green-700 text-white shadow-green-900/50 shadow-md';
    if (line.startsWith('s')) return 'bg-amber-600 text-white shadow-amber-900/50 shadow-md'; // S-Bahn usually green in some cities, orange in others. Using Amber for distinctness.
    return 'bg-blue-600 text-white';
}
