@if (empty($rows))
    <p class="muted">No data for this section.</p>
@else
    <table>
        <thead>
            <tr>
                @foreach ($headers as $header)
                    <th>{{ $header }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @foreach ($rows as $row)
                <tr>
                    @foreach ($row as $index => $cell)
                        <td @if ($index > 0 && is_numeric(str_replace([',', '%'], '', (string) $cell))) class="num" @endif>{{ $cell }}</td>
                    @endforeach
                </tr>
            @endforeach
        </tbody>
    </table>
@endif
