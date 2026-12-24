<?php

namespace StoreSuit;

defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.Security.EscapeOutput.ExceptionNotEscaped -- part() catches every message into the JSON that Admin::ajax() returns, shown with textContent; HTML output escapes them where printed.
/** Read-only aggregates. Bounded product-detail streaming never truncates a monetary total. */
final class DashboardTotals {
    /**
     * The rows of a report read that has just run (a $wpdb->get_results() result with ARRAY_A): a failed read is an error, never an
     * empty figure. Every report statement is one literal inside $wpdb->prepare() at its own call (WordPress.org's SQL review).
     */
    public static function rows( $out ) : array {
        global $wpdb;
        if ( $wpdb->last_error !== '' || !is_array( $out ) ) {
            throw new \RuntimeException(I18n::t( 'This report section could not be loaded. Other figures remain available.' ));
        }
        return $out;
    }

    /**
     * Every calendar day from $from to $to (Y-m-d), oldest first, for a zero-filled series. Walked in UTC: where midnight
     * does not exist (a daylight-saving gap) no day is lost (review M2). The till report uses it too.
     */
    public static function calendar( string $from, string $to ) : array {
        $utc = new \DateTimeZone('UTC');
        $days = array();
        $date = new \DateTimeImmutable($from, $utc);
        $last = new \DateTimeImmutable($to, $utc);
        while ( $date <= $last ) {
            $days[] = $date->format( 'Y-m-d' );
            $date = $date->modify( '+1 day' );
        }
        return $days;
    }

    public static function row( $out ) : array {
        $rows = self::rows( $out );
        if ( !isset( $rows[0] ) ) {
            throw new \RuntimeException(I18n::t( 'This report section could not be loaded. Other figures remain available.' ));
        }
        return $rows[0];
    }

    public static function due( string $currency ) : array {
        // A quote owes nothing (0.62.9); an index row written before then may still say it does, so the count leaves quotes out by status (0.65).
        global $wpdb;
        $count = (int) self::row( $wpdb->get_results( $wpdb->prepare( 'SELECT COUNT(*) n FROM %i WHERE needs_payment=1 AND currency=%s AND status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::QUOTES ), '%s' ) ) . ')', array_merge( array(OrderIndex::table(), $currency), SaleStatus::QUOTES ) ), ARRAY_A ) )['n'];
        if ( $count > 200 ) {
            return array(
                'value'    => null,
                'count'    => $count,
                'complete' => false,
            );
        }
        $value = 0.0;
        foreach ( self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT order_id FROM %i WHERE needs_payment=1 AND currency=%s AND status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::QUOTES ), '%s' ) ) . ') ORDER BY order_id LIMIT 201', array_merge( array(OrderIndex::table(), $currency), SaleStatus::QUOTES ) ), ARRAY_A ) ) as $row ) {
            $o = wc_get_order( (int) $row['order_id'] );
            if ( !$o instanceof \WC_Order ) {
                throw new \RuntimeException(I18n::t( 'This report section could not be loaded. Other figures remain available.' ));
            }
            $value += Orders::outstanding( $o );
        }
        return array(
            'value'    => $value,
            'count'    => $count,
            'complete' => true,
        );
    }

    public static function sales(
        string $prior,
        string $from,
        string $end,
        string $currency
    ) : array {
        return self::sales_totals(
            $prior,
            $from,
            $end,
            $currency
        );
    }

    /** The sales totals, the daily series, the channels and the other currencies of a period: four literal statements over the facts of the period. */
    private static function sales_totals(
        string $prior,
        string $from,
        string $end,
        string $currency
    ) : array {
        global $wpdb;
        $facts = DashboardFacts::table();
        $index = OrderIndex::table();
        // A receiptless return is a refund, not an order (0.62.9; receiptless returns are the paid build's: the free build counts every row).
        $receiptless = '';
        $totals = array(
            'net'     => 0.0,
            'gross'   => 0.0,
            'refunds' => 0.0,
            'orders'  => 0,
        );
        $previous = $totals;
        foreach ( self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT CASE WHEN f.created_at<%s THEN 0 ELSE 1 END period,SUM(f.gross) gross,SUM(f.refunds) refunds,SUM(f.gross-f.refunds) net,SUM(CASE WHEN f.status=%s THEN 0 ELSE 1 END) orders FROM %i f INNER JOIN %i i ON i.order_id=f.order_id WHERE f.created_at BETWEEN %s AND %s AND f.currency=%s AND f.status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ') GROUP BY CASE WHEN f.created_at<%s THEN 0 ELSE 1 END', array_merge( array(
            $from . ' 00:00:00',
            $receiptless,
            $facts,
            $index,
            $prior . ' 00:00:00',
            $end . ' 23:59:59',
            $currency
        ), SaleStatus::NOT_SALES, array($from . ' 00:00:00') ) ), ARRAY_A ) ) as $row ) {
            $one = array(
                'net'     => (float) $row['net'],
                'gross'   => (float) $row['gross'],
                'refunds' => (float) $row['refunds'],
                'orders'  => (int) $row['orders'],
            );
            if ( (int) $row['period'] === 1 ) {
                $totals = $one;
            } else {
                $previous = $one;
            }
        }
        $series = array();
        foreach ( self::calendar( $from, $end ) as $key ) {
            $series[$key] = array(
                'date'   => $key,
                'net'    => 0.0,
                'orders' => 0,
            );
        }
        foreach ( self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT DATE(f.created_at) day,SUM(f.gross) gross,SUM(f.refunds) refunds,SUM(f.gross-f.refunds) net,SUM(CASE WHEN f.status=%s THEN 0 ELSE 1 END) orders FROM %i f INNER JOIN %i i ON i.order_id=f.order_id WHERE f.created_at BETWEEN %s AND %s AND f.currency=%s AND f.status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ') AND f.created_at>=%s GROUP BY DATE(f.created_at)', array_merge( array(
            $receiptless,
            $facts,
            $index,
            $prior . ' 00:00:00',
            $end . ' 23:59:59',
            $currency
        ), SaleStatus::NOT_SALES, array($from . ' 00:00:00') ) ), ARRAY_A ) ) as $row ) {
            $series[$row['day']] = array(
                'date'   => $row['day'],
                'net'    => (float) $row['net'],
                'orders' => (int) $row['orders'],
            );
        }
        $channels = array();
        foreach ( self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT f.channel,SUM(f.gross) gross,SUM(f.refunds) refunds,SUM(f.gross-f.refunds) net,SUM(CASE WHEN f.status=%s THEN 0 ELSE 1 END) orders FROM %i f INNER JOIN %i i ON i.order_id=f.order_id WHERE f.created_at BETWEEN %s AND %s AND f.currency=%s AND f.status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ') AND f.created_at>=%s GROUP BY f.channel ORDER BY net DESC', array_merge( array(
            $receiptless,
            $facts,
            $index,
            $prior . ' 00:00:00',
            $end . ' 23:59:59',
            $currency
        ), SaleStatus::NOT_SALES, array($from . ' 00:00:00') ) ), ARRAY_A ) ) as $row ) {
            $channels[] = array(
                'channel' => $row['channel'],
                'net'     => (float) $row['net'],
                'orders'  => (int) $row['orders'],
            );
        }
        $excluded = array();
        foreach ( self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT f.currency,COUNT(*) count FROM %i f JOIN %i i ON i.order_id=f.order_id WHERE f.created_at BETWEEN %s AND %s AND f.currency<>%s AND f.status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ') AND f.status<>%s GROUP BY f.currency ORDER BY f.currency', array_merge( array(
            $facts,
            $index,
            $from . ' 00:00:00',
            $end . ' 23:59:59',
            $currency
        ), SaleStatus::NOT_SALES, array($receiptless) ) ), ARRAY_A ) ) as $row ) {
            $excluded[] = array(
                'currency' => $row['currency'],
                'count'    => (int) $row['count'],
            );
        }
        return array(
            'totals'   => $totals,
            'previous' => $previous,
            'series'   => array_values( $series ),
            'channels' => $channels,
            'excluded' => $excluded,
        );
    }

    public static function top( string $from, string $to, string $currency ) : array {
        global $wpdb;
        $top = array();
        $deadline = microtime( true ) + 2.5;
        $facts = DashboardFacts::table();
        $index = OrderIndex::table();
        $at = $from . ' 00:00:00';
        $after = 0;
        $stop = $to . ' 23:59:59';
        do {
            if ( microtime( true ) > $deadline ) {
                throw new \RuntimeException(I18n::t( 'Product ranking is taking too long. Sales totals are complete; open the detailed product report.' ));
            }
            // Keyset in the period index's own order (currency, created_at, then the primary key): each batch reads about
            // 500 index entries after the last one, never the whole window again (8.30 dashboard review I1).
            // Never a sale (SaleStatus::NOT_SALES): one placeholder per status.
            $rows = self::rows( $wpdb->get_results( $wpdb->prepare( 'SELECT f.order_id,f.created_at,f.items_json FROM %i f FORCE INDEX (`period`) JOIN %i i ON i.order_id=f.order_id WHERE f.currency=%s AND f.created_at>=%s AND f.created_at<=%s AND (f.created_at>%s OR f.order_id>%d) AND f.status NOT IN (' . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ') ORDER BY f.created_at,f.order_id LIMIT 500', array_merge( array(
                $facts,
                $index,
                $currency,
                $at,
                $stop,
                $at,
                $after
            ), SaleStatus::NOT_SALES ) ), ARRAY_A ) );
            foreach ( $rows as $row ) {
                $items = json_decode( $row['items_json'], true );
                if ( !is_array( $items ) ) {
                    throw new \RuntimeException(I18n::t( 'The reporting index could not be read. No partial total was shown.' ));
                }
                foreach ( $items as $item ) {
                    if ( !is_array( $item ) ) {
                        throw new \RuntimeException(I18n::t( 'The reporting index could not be read. No partial total was shown.' ));
                    }
                    $id = (int) ($item['id'] ?? 0);
                    $name = (string) ($item['name'] ?? '');
                    $key = ( $id ?: 'deleted-' . $name );
                    if ( !isset( $top[$key] ) ) {
                        $top[$key] = array(
                            'id'   => $id,
                            'name' => $name,
                            'qty'  => 0.0,
                            'net'  => 0.0,
                        );
                    }
                    $top[$key]['qty'] += (float) ($item['qty'] ?? 0);
                    $top[$key]['net'] += (float) ($item['net'] ?? 0);
                }
                $at = (string) $row['created_at'];
                $after = (int) $row['order_id'];
            }
        } while ( count( $rows ) === 500 );
        if ( microtime( true ) > $deadline ) {
            throw new \RuntimeException(I18n::t( 'Product ranking is taking too long. Sales totals are complete; open the detailed product report.' ));
        }
        usort( $top, static fn( $a, $b ) => $b['qty'] <=> $a['qty'] );
        return array_slice( $top, 0, 5 );
    }

    /**
     * The store sales another plugin's till records (admin audit A3, 28 Oct 2026: a store's own till plugin recorded 323 sales the
     * till screens and the store collections read as none): the orders of the store channel in the period that StoreRuler's till
     * did not make (no _rpsw_pos; the till is the paid build's, so the free build reads every one), from the source that made most
     * of them (WooCommerce's created_via). Null when there are none. StoreRuler's own sources are not another till (own_source()).
     * @return array{source:string,orders:int,net:float}|null
     */
    public static function other_till( string $from, string $to, string $currency ) : ?array {
        global $wpdb;
        $facts = DashboardFacts::table();
        $hpos = \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();
        // The till's own sales carry its meta key (the paid build's); the free build has no till, so its key matches nothing.
        $own = '';
        $args = array_merge( array(
            $facts,
            $from . ' 00:00:00',
            $to . ' 23:59:59',
            $currency
        ), SaleStatus::NOT_SALES );
        if ( $hpos ) {
            $rows = $wpdb->get_results( $wpdb->prepare( "SELECT (SELECT d.created_via FROM %i d WHERE d.order_id=f.order_id) source,COUNT(*) orders,SUM(f.gross-f.refunds) net FROM %i f WHERE f.channel='pos' AND f.created_at BETWEEN %s AND %s AND f.currency=%s AND f.status NOT IN (" . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ") AND NOT EXISTS (SELECT 1 FROM %i m WHERE m.order_id=f.order_id AND m.meta_key=%s) GROUP BY source ORDER BY orders DESC", array_merge( array($wpdb->prefix . 'wc_order_operational_data'), $args, array($wpdb->prefix . 'wc_orders_meta', $own) ) ), ARRAY_A );
        } else {
            $rows = $wpdb->get_results( $wpdb->prepare( "SELECT (SELECT v.meta_value FROM %i v WHERE v.post_id=f.order_id AND v.meta_key='_created_via' LIMIT 1) source,COUNT(*) orders,SUM(f.gross-f.refunds) net FROM %i f WHERE f.channel='pos' AND f.created_at BETWEEN %s AND %s AND f.currency=%s AND f.status NOT IN (" . implode( ',', array_fill( 0, count( SaleStatus::NOT_SALES ), '%s' ) ) . ") AND NOT EXISTS (SELECT 1 FROM %i m WHERE m.post_id=f.order_id AND m.meta_key=%s) GROUP BY source ORDER BY orders DESC", array_merge( array($wpdb->postmeta), $args, array($wpdb->postmeta, $own) ) ), ARRAY_A );
        }
        $rows = array_values( array_filter( self::rows( $rows ), static fn( $row ) => !self::own_source( (string) ($row['source'] ?? '') ) ) );
        if ( !$rows ) {
            return null;
        }
        $orders = (int) array_sum( array_column( $rows, 'orders' ) );
        $net = round( (float) array_sum( array_column( $rows, 'net' ) ), wc_get_price_decimals() );
        return array(
            'source' => ( sanitize_text_field( (string) ($rows[0]['source'] ?? '') ) ?: I18n::t( 'another plugin' ) ),
            'orders' => $orders,
            'net'    => $net,
        );
    }

    /**
     * A created_via StoreRuler itself writes: the Order desk ("storesuit", also its quotes and marketplace orders), the till, the
     * marketplace engine. The home page said "sales recorded with storesuit are not included" about the Order desk's store sales,
     * which the till report and the store's collections do read (Till::VIA, Finance::mirror()): they were not another till, and
     * the name is internal.
     */
    private static function own_source( string $source ) : bool {
        return str_starts_with( $source, 'storesuit' ) || str_starts_with( $source, 'storeruler' );
    }

    public static function part(
        array &$errors,
        string $key,
        callable $read,
        $fallback
    ) {
        try {
            return $read();
        } catch ( \Throwable $e ) {
            $known = array(I18n::t( 'Product ranking is taking too long. Sales totals are complete; open the detailed product report.' ), I18n::t( 'The reporting index could not be read. No partial total was shown.' ));
            $errors[$key] = ( in_array( $e->getMessage(), $known, true ) ? $e->getMessage() : I18n::t( 'This report section could not be loaded. Other figures remain available.' ) );
            return $fallback;
        }
    }

}
