import { useState, useEffect, useRef, KeyboardEvent, MouseEvent } from 'react'
import { fetchSuggestions } from '../utils/api'
import type { Station } from '../types'

interface Props {
    value: string
    onChange: (value: string) => void
    onSelect: (station: Station) => void
    disabled?: boolean
    placeholder?: string
}

export default function Autocomplete({ value, onChange, onSelect, disabled, placeholder }: Props) {
    const [suggestions, setSuggestions] = useState<Station[]>([])
    const [selectedIndex, setSelectedIndex] = useState(-1)
    const [showDropdown, setShowDropdown] = useState(false)
    const [loading, setLoading] = useState(false)
    const [isFocused, setIsFocused] = useState(false)
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!value || value.length < 1) {
            setSuggestions([])
            if (!isFocused) setShowDropdown(false)
            return
        }
        if (!isFocused) return

        if (timeoutRef.current) clearTimeout(timeoutRef.current)

        setLoading(true)
        timeoutRef.current = setTimeout(async () => {
            try {
                const data = await fetchSuggestions(value)
                setSuggestions(data)
                if (isFocused) setShowDropdown(true)
            } catch (error) {
                console.error('Autocomplete error:', error)
                setSuggestions([])
            } finally {
                setLoading(false)
            }
        }, 300)

        return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current) }
    }, [value, isFocused])

    useEffect(() => {
        return () => { if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current) }
    }, [])

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (!showDropdown || suggestions.length === 0) return

        if (e.key === 'ArrowDown') {
            e.preventDefault()
            setSelectedIndex(prev => Math.min(prev + 1, suggestions.length - 1))
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setSelectedIndex(prev => Math.max(prev - 1, -1))
        } else if (e.key === 'Enter' && selectedIndex >= 0) {
            e.preventDefault()
            handleSelect(suggestions[selectedIndex])
        } else if (e.key === 'Escape') {
            setShowDropdown(false)
        }
    }

    const handleSelect = (suggestion: Station) => {
        if (!suggestion) return
        onSelect(suggestion)
        onChange(suggestion.name)
        setShowDropdown(false)
        setSelectedIndex(-1)
        setIsFocused(false)
    }

    const handleFocus = () => {
        setIsFocused(true)
        if (blurTimeoutRef.current) {
            clearTimeout(blurTimeoutRef.current)
            blurTimeoutRef.current = null
        }
        if (value && suggestions.length > 0) setShowDropdown(true)
    }

    const handleBlur = () => {
        setIsFocused(false)
        blurTimeoutRef.current = setTimeout(() => setShowDropdown(false), 200)
    }

    useEffect(() => {
        const handleClickOutside = (event: Event) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setShowDropdown(false)
                setIsFocused(false)
            }
        }
        if (showDropdown) {
            document.addEventListener('mousedown', handleClickOutside)
            return () => document.removeEventListener('mousedown', handleClickOutside)
        }
    }, [showDropdown])

    return (
        <div className="autocomplete-container" ref={containerRef}>
            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
                disabled={disabled}
                placeholder={placeholder || (disabled ? 'Waiting for services...' : 'Search station...')}
            />
            {showDropdown && isFocused && (
                <div className="autocomplete-dropdown">
                    {loading ? (
                        <div className="autocomplete-item">Loading...</div>
                    ) : suggestions.length === 0 ? (
                        <div className="autocomplete-item">No stations found</div>
                    ) : (
                        suggestions.map((suggestion, index) => (
                            <div
                                key={`${suggestion.stopId || suggestion.name}-${index}`}
                                className={`autocomplete-item ${index === selectedIndex ? 'selected' : ''}`}
                                onClick={(e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); handleSelect(suggestion) }}
                                onMouseDown={(e: MouseEvent) => { e.preventDefault(); handleSelect(suggestion) }}
                                onMouseEnter={() => setSelectedIndex(index)}
                                style={{ cursor: 'pointer' }}
                            >
                                <div style={{ fontWeight: 500 }}>{suggestion.name}</div>
                                {suggestion.stopId && (
                                    <div style={{ fontSize: '0.8rem', color: '#6b7280', marginTop: '4px' }}>
                                        ID: {suggestion.stopId}
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    )
}
